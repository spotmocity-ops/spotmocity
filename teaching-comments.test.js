const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "teaching-comments.html"), "utf8");
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const exposed = script.replace(
    /    render\(\);\s*\}\)\(\);\s*$/,
    "    globalThis.generator = { data, phrases, advicePhrases, reportPhrases, reportAdvice, shortAdvice, fourWord, fourWordAdvice, fourWordSynonyms, makeFourOptions, synonymPools, sections, makeChoices, makeComment, shortLength };\n})();"
);
assert.notEqual(exposed, script, "Could not expose the generator for testing");
const element = { addEventListener() {} };
const context = { document: { getElementById: () => element } };
vm.runInNewContext(exposed, context);
const { data, phrases, advicePhrases, reportPhrases, reportAdvice, shortAdvice, fourWord, fourWordAdvice, fourWordSynonyms, makeFourOptions, synonymPools, sections, makeChoices, makeComment, shortLength } = context.generator;

test("every selectable label has three distinct nonempty wordings", () => {
    assert.ok(Object.keys(synonymPools).length >= 6);
    for (const [grade, options] of Object.entries(data)) {
        for (const section of sections) {
            const groups = section.categorized ? Object.values(options[section.key]) : [options[section.key]];
            if (section.key === "learning" && options.generalLearning) groups.push(options.generalLearning);
            for (const labels of groups) {
                for (const label of labels) {
                    const bank = section.key === "improvement" ? advicePhrases : phrases;
                    const wordings = bank[label];
                    assert.ok(Array.isArray(wordings) && wordings.length >= 3, `${grade}: ${label}`);
                    assert.ok(wordings.every(text => typeof text === "string" && text.trim()), label);
                    assert.equal(new Set(wordings).size, wordings.length, label);
                }
            }
        }
    }
});

test("expanded personality labels remain available and work in all comment formats", () => {
    const additions = {
        kindergarten: ["溫和有禮", "活潑好動", "安靜乖巧", "樂觀開朗", "純真率直", "細心觀察", "勇敢自信", "善解人意"],
        primary: ["沉穩踏實", "熱情友善", "心思細膩", "好奇好問", "真誠坦率", "積極進取", "幽默開朗", "堅毅不屈"],
        secondary: ["穩重內斂", "豁達開朗", "求真務實", "敏銳洞察", "堅毅果敢", "溫文儒雅", "創意十足", "成熟自律"]
    };
    const counts = { kindergarten: 18, primary: 24, secondary: 18 };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    for (const [grade, labels] of Object.entries(additions)) {
        const options = data[grade];
        assert.equal(options.personality.length, counts[grade]);
        assert.equal(new Set(options.personality).size, counts[grade]);
        const [subject, subjectLabels] = Object.entries(options.learning)[0];
        const [category, adviceLabels] = Object.entries(options.improvement)[0];
        for (const label of labels) {
            assert.ok(options.personality.includes(label), `${grade}: ${label}`);
            const state = {
                personality: [{ category: "", text: label }],
                conduct: [],
                learning: [{ category: subject, text: subjectLabels[0] }],
                improvement: [{ category, text: adviceLabels[0] }],
                custom: {}
            };
            const choices = makeChoices(state);
            for (const mode of ["original", "report"]) {
                const snapshot = { state, name: "", nameStyle: "none", grade, mode, target: 120 };
                for (let version = 0; version < 3; version++) {
                    const text = makeComment(snapshot, version, 0, choices, offsets);
                    const bank = mode === "report" ? reportPhrases : phrases;
                    assert.ok(text.includes(bank[label][choices.personality[0][version]]), `${label}: ${text}`);
                    const short = makeComment({ ...snapshot, target: "25-35" }, version, 0, choices, offsets);
                    assert.ok((fourWordSynonyms[fourWord(label)] || [fourWord(label)]).some(word => short.includes(word)), `${label}: ${short}`);
                }
                const context = makeComment({ ...snapshot, name: "陳小明", nameStyle: "context" }, 0, 0, choices, offsets);
                assert.ok(context.startsWith(label + "的陳小明，"), context);
            }
            const four = { state, grade, target: "four", four: makeFourOptions(state) };
            for (const version of [0, 2]) {
                const text = makeComment(four, version, 0);
                assert.match(text, /^[\u3400-\u9fff]{4}，[\u3400-\u9fff]{4}$/);
                assert.ok((fourWordSynonyms[fourWord(label)] || [fourWord(label)]).includes(text.split("，")[0]), text);
            }
        }
    }
    for (const label of ["細膩敏感", "獨立自主", "幽默風趣", "富有同理心", "好奇心強", "沉穩冷靜"]) {
        assert.ok(data.primary.personality.includes(label), label);
    }
});

test("learning and improvement categories contain the requested number of options", () => {
    for (const [grade, options] of Object.entries(data)) {
        for (const section of ["learning", "improvement"]) {
            for (const [category, labels] of Object.entries(options[section])) {
                const minimum = grade === "kindergarten" && category === "學習與活動探索" ? 5 : 6;
                assert.ok(labels.length >= minimum && labels.length <= 8, `${grade} ${section} ${category}: ${labels.length}`);
                assert.equal(new Set(labels).size, labels.length, `${grade} ${category}`);
            }
        }
    }
});

test("subject-improvement tabs generate constructive advice in every format", () => {
    const categories = {
        kindergarten: ["學習與活動探索", ["語言表達待豐富", "小手肌與美勞需多練習", "唱遊律動可更投入", "認知與觀察力待培養", "繪本閱讀興趣待提升"]],
        primary: ["各科學習提升", ["中文閱讀與寫作待加強", "字跡工整度有待提升", "英文聽說與單字需鞏固", "數學運算與審題需細心", "常識探索與提問可更主動", "術科與體能可多參與"]],
        secondary: ["學科深度與突破", ["中國語文思辨與文筆待深化", "英國語文運用與詞彙需拓展", "數學邏輯推理與解題需加強", "科學探究與數據分析待提升", "人文學科脈絡整理需加強", "資訊科技與實作能力待提升"]]
    };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    assert.ok(!data.kindergarten.improvement["生活自理"].includes("進食再專心一點"));
    for (const [grade, [category, labels]] of Object.entries(categories)) {
        assert.deepEqual(Array.from(data[grade].improvement[category]), labels);
        const [subject, subjectLabels] = Object.entries(data[grade].learning)[0];
        for (const label of labels) {
            const state = {
                personality: [{ category: "", text: data[grade].personality[0] }],
                conduct: [],
                learning: [{ category: subject, text: subjectLabels[0] }],
                improvement: [{ category, text: label }],
                custom: {}
            };
            const choices = makeChoices(state);
            for (const mode of ["original", "report"]) {
                const snapshot = { state, name: "", nameStyle: "none", grade, mode, target: 120 };
                for (let version = 0; version < 3; version++) {
                    const text = makeComment(snapshot, version, 0, choices, offsets);
                    assert.ok(text.includes(reportAdvice[label]), `${label}: ${text}`);
                    assert.ok(!text.includes(label), text);
                    const short = makeComment({ ...snapshot, target: "25-35" }, version, 0, choices, offsets);
                    assert.ok(short.includes(shortAdvice[label]), `${label}: ${short}`);
                }
            }
            const snapshot = { state, grade, target: "four", four: makeFourOptions(state) };
            assert.ok(makeComment(snapshot, 2, 0).endsWith(fourWordAdvice[label]), label);
        }
    }
});

test("improvement directions do not offer duplicate alternatives", () => {
    const duplicates = [
        ["缺乏課後複習習慣", "缺乏課後溫習習慣", "保持規律複習"],
        ["讀書方法較死板", "讀書方法較死記硬背"],
        ["有偏科現象", "有明顯偏科現象", "平衡各科發展"],
        ["時間管理待加強", "妥善規劃時間管理"],
        ["想法多但行動力弱", "想法多但執行力弱", "將想法轉化為行動"],
        ["抗壓性與自信心不足", "抗壓性與自信不足", "抗壓性/自信心不足"],
        ["上課容易分心", "上課容易分心走神", "提升上課專注度"],
        ["欠交或遲交功課", "準時完成功課"],
        ["不敢舉手發言", "多主動舉手發言"]
    ];
    const used = new Set();
    for (const options of Object.values(data)) {
        const labels = Object.values(options.improvement).flat();
        labels.forEach(label => used.add(label));
        for (const group of duplicates) {
            assert.ok(labels.filter(label => group.includes(label)).length <= 1, group.join(" / "));
        }
    }
    assert.deepEqual(Object.keys(advicePhrases).filter(label => !used.has(label)), []);
});

test("classroom focus labels generate encouraging wording for every age group", () => {
    const cases = {
        kindergarten: ["聽故事或活動易分心", "集體活動較難安坐", "容易被周圍事物吸引", "聽指令需多點專注"],
        primary: ["上課容易分心走神", "愛玩文具或小動作多", "上課愛與同學講話", "未舉手容易插嘴發言", "易受周圍環境干擾"],
        secondary: ["上課容易分心或發呆", "課堂愛私下交談", "易受雜務或電子產品分心", "聽講專注度待提升"]
    };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    for (const [grade, labels] of Object.entries(cases)) {
        for (const label of labels) {
            assert.ok(data[grade].improvement["課堂專注與紀律"].includes(label), `${grade}: ${label}`);
            const state = { personality: [], conduct: [], learning: [], improvement: [
                { category: "課堂專注與紀律", text: label }
            ], custom: {} };
            const choices = makeChoices(state);
            for (let version = 0; version < 3; version++) {
                const text = makeComment({ state, name: "測試學生", grade, target: 120 }, version, 0, choices, offsets);
                assert.ok(text.includes(reportAdvice[label]), label);
                assert.ok(!text.includes(label), label);
            }
        }
    }
});

test("advice uses one formal opening, joins all directions, and ends with one encouragement", () => {
    const openings = ["期許日後能", "若能進一步", "展望新學期，望能", "建議來年多加", "惟於學習過程中，宜進一步"];
    const endings = ["，整體表現定必更見進步。", "，學業成績定能更上一層樓。", "，深信定能突破自我，再創佳績。", "，日後必有所成。", "，定能取得更優異之成果。"];
    const state = {
        personality: [{ category: "", text: "開朗樂觀" }], conduct: [], learning: [],
        improvement: [
            { category: "學習習慣", text: "計算或抄寫粗心" },
            { category: "課堂專注與紀律", text: "上課容易分心走神" }
        ],
        custom: { improvement: "耐心等待" }
    };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const choices = makeChoices(state);
    for (const mode of ["original", "report"]) {
        const snapshot = { state, name: "", nameStyle: "none", grade: "primary", mode, target: 120 };
        for (let revision = 0; revision < 5; revision++) {
            const text = makeComment(snapshot, 0, revision, choices, offsets);
            assert.equal(openings.filter(opening => text.includes(opening)).length, 1, text);
            assert.ok(text.includes(openings[revision]), text);
            assert.ok(text.endsWith(endings[revision]), text);
            assert.ok(text.includes(reportAdvice["計算或抄寫粗心"]) && text.includes(reportAdvice["上課容易分心走神"]), text);
            assert.match(text, /，(?:並|同時)在「耐心等待」方面持續努力/);
            assert.equal(text.split("。").length - 1, 2, text);
        }
        for (const target of ["25-35", "50-65", "100-120", "150-180"]) {
            for (let version = 0; version < 3; version++) {
                const text = makeComment({ ...snapshot, target }, version, 0, choices, offsets);
                assert.equal(openings.filter(opening => text.includes(opening)).length, 1, text);
                assert.equal(endings.filter(ending => text.endsWith(ending)).length, 1, text);
                assert.ok(text.includes("耐心等待"), text);
            }
        }
    }
    assert.ok(!html.includes(["接", "下", "來"].join("")));
});

test("three cards preserve section order and distinct positive observations", () => {
    const state = {
        personality: [{ category: "", text: "開朗樂觀" }, { category: "", text: "溫和有禮" }],
        conduct: [{ category: "", text: "樂於助人" }],
        learning: [{ category: "中文", text: "字跡端正秀麗" }, { category: "數學", text: "計算準確度高" }],
        improvement: [{ category: "學習習慣", text: "計算或抄寫粗心" }, { category: "學科與表達", text: "不敢舉手發言" }],
        custom: {}
    };
    const choices = makeChoices(state);
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const comments = [0, 1, 2].map(version => makeComment({ state, name: "測試學生", target: 120 }, version, 0, choices, offsets));
    for (const section of sections) {
        for (const [index, item] of state[section.key].entries()) {
            const bank = phrases;
            const assigned = Array.from(choices[section.key][index]);
            assert.equal(new Set(assigned).size, 3, item.text);
            comments.forEach((text, version) => assert.ok(text.includes(section.key === "improvement"
                ? reportAdvice[item.text] : bank[item.text][assigned[version]]), item.text));
        }
    }
    comments.forEach(text => {
        const [personality, conduct, learning, improvement] = text.split("。");
        assert.ok(personality.startsWith("測試學生") && personality.includes("，同時"));
        assert.ok(!conduct.includes("測試學生"));
        assert.ok(learning.includes("中文") && learning.includes("數學") && learning.includes("，同時"));
        assert.match(improvement, /，(?:並|同時)/);
        assert.equal(text.split("測試學生").length - 1, 1);
        assert.ok(!improvement.includes("："));
        assert.ok(!text.includes("undefined"));
    });
    const revised = makeComment({ state, name: "測試學生", target: 120 }, 0, 1, choices, offsets);
    assert.notEqual(revised, comments[0]);
});

test("wording assignments respond to randomness without repeating across cards", () => {
    const state = { personality: [{ category: "", text: "開朗樂觀" }], conduct: [], learning: [], improvement: [] };
    vm.runInNewContext("Math.random = () => 0", context);
    const first = Array.from(makeChoices(state).personality[0]);
    vm.runInNewContext("Math.random = () => 0.999", context);
    const second = Array.from(makeChoices(state).personality[0]);
    assert.notDeepEqual(first, second);
    assert.equal(new Set(first).size, 3);
    assert.equal(new Set(second).size, 3);
});

test("multiple observations in the same subject share its name and use connectors", () => {
    const state = { personality: [], conduct: [], learning: [
        { category: "數學", text: "計算準確度高" }, { category: "數學", text: "概念清晰" }
    ], improvement: [], custom: {} };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const comment = makeComment({ state, name: "測試學生", target: 120 }, 1, 0, makeChoices(state), offsets);
    assert.equal(comment.split("數學").length - 1, 1);
    assert.ok(comment.includes("，同時"));
});

test("the same general learning trait can be associated with multiple subjects", () => {
    const state = { personality: [], conduct: [], learning: [
        { category: "中文", text: "勇於發問" }, { category: "數學", text: "勇於發問" }
    ], improvement: [], custom: {} };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const choices = makeChoices(state);
    for (let version = 0; version < 3; version++) {
        const comment = makeComment({ state, name: "測試學生", grade: "primary", target: 120 }, version, 0, choices, offsets);
        assert.ok(comment.includes("中文方面" + phrases["勇於發問"][choices.learning[0][version]]));
        assert.ok(comment.includes("數學方面" + phrases["勇於發問"][choices.learning[1][version]]));
    }
});

test("custom observations remain present and generate without predefined labels", () => {
    const state = { personality: [], conduct: [], learning: [], improvement: [], custom: {
        personality: "觀察細膩", conduct: "善待同伴", learning: "留心科學活動", improvement: "耐心等待"
    } };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const comment = makeComment({ state, name: "測試學生", target: 120 }, 0, 0, makeChoices(state), offsets);
    for (const text of Object.values(state.custom)) assert.ok(comment.includes(text));
});

test("the name appears once at the start for every section combination", () => {
    const options = data.kindergarten;
    const examples = {
        personality: { category: "", text: options.personality[0] },
        conduct: { category: "", text: options.conduct[0] },
        learning: { category: "語言故事", text: options.learning["語言故事"][0] },
        improvement: { category: "生活自理", text: options.improvement["生活自理"][0] }
    };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    for (const grade of Object.keys(data)) {
        for (let mask = 1; mask < 16; mask++) {
            const state = { personality: [], conduct: [], learning: [], improvement: [], custom: {} };
            sections.forEach((section, index) => {
                if (mask & (1 << index)) state[section.key].push(examples[section.key]);
            });
            const choices = makeChoices(state);
            for (let version = 0; version < 3; version++) {
                const comment = makeComment({ state, name: "測試學生", grade, target: 120 }, version, 0, choices, offsets);
                assert.ok(comment.startsWith("測試學生"), `${grade} ${mask} ${version}`);
                assert.equal(comment.split("測試學生").length - 1, 1, `${grade} ${mask} ${version}`);
                assert.ok(!comment.includes("："));
                const endings = ["期待看見每一步成長。", "願學習的每一天都有新的收穫。", "相信持續努力會帶來進步。", "期待未來繼續穩步向前。",
                    "老師期待看見更多進步。", "希望每天都開心成長。", "繼續加油，一起慢慢進步。", "願每天都有新的收穫。"];
                const expectedEndings = mask & 8 ? synonymPools.adviceEnding : endings;
                assert.equal(expectedEndings.filter(ending => comment.endsWith(ending)).length, 1);
                if (grade === "kindergarten") assert.doesNotMatch(comment, /畫卷|添上一抹亮色|留下筆觸|成長的足跡/);
            }
        }
    }
});

test("name display styles work across report modes and target lengths", () => {
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const examples = {
        personality: { category: "", text: "開朗樂觀" },
        conduct: { category: "", text: "樂於助人" },
        learning: { category: "數學", text: "計算準確度高" },
        improvement: { category: "學習習慣", text: "計算或抄寫粗心" }
    };
    for (let mask = 1; mask < 16; mask++) {
        const state = { personality: [], conduct: [], learning: [], improvement: [], custom: {} };
        sections.forEach((section, index) => {
            if (mask & (1 << index)) state[section.key].push(examples[section.key]);
        });
        const choices = makeChoices(state);
        for (const mode of ["original", "report"]) {
            for (const target of ["25-35", "50-65", "100-120", "150-180"]) {
                for (const nameStyle of ["none", "start", "context"]) {
                    const snapshot = { state, name: "陳小明", nameStyle, mode, target, grade: "primary" };
                    for (let version = 0; version < 3; version++) {
                        const text = makeComment(snapshot, version, 0, choices, offsets);
                        assert.equal(text.split("陳小明").length - 1, nameStyle === "none" ? 0 : 1, text);
                        if (nameStyle === "start") {
                            assert.ok(text.startsWith("陳小明"), text);
                            assert.doesNotMatch(text, /^陳小明[，,：:。]/, text);
                            assert.doesNotMatch(text, /^陳小明(?:從日常表現看|平日可見|日常觀察可見|期許|期盼|期望|建議|鼓勵)/, text);
                            for (let revision = 1; revision <= 3; revision++) {
                                const revised = makeComment(snapshot, version, revision, choices, offsets);
                                assert.ok(revised.startsWith("陳小明"), revised);
                                assert.doesNotMatch(revised, /^陳小明[，,：:。]|^陳小明(?:從日常表現看|平日可見|日常觀察可見|期許|期盼|期望|建議|鼓勵)/, revised);
                            }
                        }
                        if (nameStyle === "context") {
                            assert.ok(text.startsWith(mask & 1 ? "開朗樂觀的陳小明，" : "在師長眼中，陳小明，"), text);
                        }
                        assert.doesNotMatch(text, /undefined|，，|，。|^，/);
                    }
                }
            }
        }
    }
});

test("name-first style connects naturally when only custom advice is provided", () => {
    const state = { personality: [], conduct: [], learning: [], improvement: [], custom: { improvement: "耐心等待" } };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    for (const mode of ["original", "report"]) {
        for (const target of ["25-35", "50-65", "100-120", "150-180"]) {
            const snapshot = { state, name: "陳小明", nameStyle: "start", mode, target, grade: "primary" };
            const text = makeComment(snapshot, 0, 0, makeChoices(state), offsets);
            assert.ok(text.startsWith("陳小明") && text.includes("耐心等待"), text);
            assert.doesNotMatch(text, /^陳小明[，,：:。]|^陳小明(?:其他改善方向|期許|建議|鼓勵)/, text);
        }
    }
});

test("context name style retains all other observations and leaves eight-character mode nameless", () => {
    const state = {
        personality: [{ category: "", text: "開朗樂觀" }, { category: "", text: "溫和有禮" }],
        conduct: [{ category: "", text: "樂於助人" }],
        learning: [{ category: "數學", text: "計算準確度高" }],
        improvement: [{ category: "學習習慣", text: "計算或抄寫粗心" }],
        custom: { personality: "觀察細膩" }
    };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const snapshot = { state, name: "陳小明", nameStyle: "context", mode: "report", target: "100-120", grade: "primary" };
    const text = makeComment(snapshot, 0, 0, makeChoices(state), offsets);
    assert.ok(text.startsWith("開朗樂觀的陳小明，"), text);
    assert.match(text, /溫和|有禮|禮貌/);
    assert.ok(text.includes("觀察細膩") && text.includes("數學"), text);
    const four = { ...snapshot, target: "four", four: makeFourOptions(state) };
    for (let version = 0; version < 3; version++) {
        assert.match(makeComment(four, version, 0), /^[\u3400-\u9fff]{4}，[\u3400-\u9fff]{4}$/);
    }
});

test("formal mode covers every label without colloquial or figurative language", () => {
    const informal = /喔|呢|啦|呀|棒棒|畫卷|添上一抹亮色|留下筆觸|走進故事的世界|甜甜的/;
    for (const [grade, options] of Object.entries(data)) {
        for (const section of sections) {
            const groups = section.categorized ? Object.values(options[section.key]) : [options[section.key]];
            if (section.key === "learning" && options.generalLearning) groups.push(options.generalLearning);
            for (const label of groups.flat()) {
                if (section.key === "improvement") {
                    assert.ok(reportAdvice[label], `${grade}: ${label}`);
                    assert.doesNotMatch(reportAdvice[label], informal, label);
                    assert.ok(!reportAdvice[label].includes(label), label);
                } else {
                    assert.equal(reportPhrases[label].length, 3, label);
                    assert.equal(new Set(reportPhrases[label]).size, 3, label);
                    reportPhrases[label].forEach(text => assert.doesNotMatch(text, informal, label));
                }
            }
        }
    }
});

test("formal versions retain selected observations and section order for every grade", () => {
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    for (const [grade, options] of Object.entries(data)) {
        const [subject, subjectLabels] = Object.entries(options.learning)[0];
        const [category, adviceLabels] = Object.entries(options.improvement)[0];
        const state = {
            personality: [{ category: "", text: options.personality[0] }],
            conduct: [{ category: "", text: options.conduct[0] }],
            learning: [{ category: subject, text: subjectLabels[0] }],
            improvement: [{ category, text: adviceLabels[0] }],
            custom: {}
        };
        const choices = makeChoices(state);
        const snapshot = { state, name: "測試學生", grade, target: 120, mode: "report" };
        const comments = [0, 1, 2].map(version => makeComment(snapshot, version, 0, choices, offsets));
        assert.equal(new Set(comments).size, 3);
        comments.forEach((text, version) => {
            const positions = sections.map(section => {
                const item = state[section.key][0];
                const phrase = section.key === "improvement"
                    ? reportAdvice[item.text]
                    : reportPhrases[item.text][choices[section.key][0][version]];
                return text.indexOf(phrase);
            });
            assert.ok(!text.includes("測試學生"));
            assert.ok(text.includes(subject));
            assert.ok(positions.every(position => position >= 0));
            assert.ok(positions.every((position, index) => !index || position > positions[index - 1]));
            assert.doesNotMatch(text, /喔|呢|啦|呀|棒棒|畫卷|添上一抹亮色|留下筆觸/);
            assert.notEqual(makeComment(snapshot, version, 1, choices, offsets), text);
        });
    }
});

test("formal mode preserves custom observations and supports every section independently", () => {
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    for (const section of sections) {
        const state = { personality: [], conduct: [], learning: [], improvement: [], custom: {} };
        state.custom[section.key] = section.key === "improvement" ? "耐心等待" : "觀察細膩";
        const snapshot = { state, name: "測試學生", grade: "kindergarten", target: 120, mode: "report" };
        for (let version = 0; version < 3; version++) {
            const text = makeComment(snapshot, version, 0, makeChoices(state), offsets);
            assert.ok(!text.includes("測試學生"));
            assert.ok(text.includes(state.custom[section.key]));
            assert.doesNotMatch(text, /undefined|。的其他/);
        }
    }
});

test("four-character banks cover every selectable observation", () => {
    const format = /^[\u3400-\u9fff]{4}$/;
    const pools = Object.fromEntries(sections.map(section => [section.key, new Set()]));
    for (const [grade, options] of Object.entries(data)) {
        for (const section of sections) {
            const groups = section.categorized ? Object.values(options[section.key]) : [options[section.key]];
            if (section.key === "learning" && options.generalLearning) groups.push(options.generalLearning);
            for (const label of groups.flat()) {
                const word = section.key === "improvement" ? fourWordAdvice[label] : fourWord(label);
                assert.match(word || "", format, `${grade} ${section.key} ${label}`);
                if (section.key === "improvement") assert.ok(shortAdvice[label], label);
                pools[section.key].add(word);
            }
        }
    }
    for (const [section, words] of Object.entries(pools)) assert.ok(words.size >= 12, section);
    for (const [label, alternatives] of Object.entries(fourWordSynonyms)) {
        alternatives.forEach(word => assert.match(word, format, label));
    }
});

test("four-character mode generates three distinct and evidence-based eight-character comments", () => {
    const state = {
        personality: [{ category: "", text: "開朗樂觀" }], conduct: [],
        learning: [{ category: "數學", text: "計算準確度高" }],
        improvement: [{ category: "課堂專注與紀律", text: "上課容易分心走神" }],
        custom: {}
    };
    const snapshot = { state, name: "陳小明", grade: "primary", mode: "original", target: "four", four: makeFourOptions(state) };
    const comments = [0, 1, 2].map(version => makeComment(snapshot, version, 0));
    assert.equal(new Set(comments).size, 3);
    for (const text of comments) {
        assert.match(text, /^[\u3400-\u9fff]{4}，[\u3400-\u9fff]{4}$/);
        assert.ok(!text.includes("陳小明"));
    }
    assert.ok(comments[0].includes("，"));
    assert.match(comments[2], /宜加專注|望更專注|期能專心/);
    for (let version = 0; version < 3; version++) {
        for (let revision = 0; revision < 10; revision++) {
            assert.match(makeComment(snapshot, version, revision), /^[\u3400-\u9fff]{4}，[\u3400-\u9fff]{4}$/);
        }
    }
});

test("short reports preserve the selected four areas and full encouragement without names", () => {
    const state = {
        personality: [{ category: "", text: "開朗樂觀" }],
        conduct: [{ category: "", text: "樂於助人" }],
        learning: [{ category: "數學", text: "計算準確度高" }],
        improvement: [{ category: "課堂專注與紀律", text: "上課容易分心走神" }],
        custom: {}
    };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const snapshot = { state, name: "陳小明", grade: "primary", mode: "report", target: "25-35" };
    const comment = makeComment(snapshot, 0, 0, makeChoices(state), offsets);
    assert.ok(shortLength(comment) > 35, comment);
    assert.ok(!comment.includes("陳小明"));
    for (const word of ["開朗樂觀", "樂於助人", "數學", "計算準確", "專心聽課"]) assert.ok(comment.includes(word), comment);
});

test("short reports retain multiple subjects even when encouragement exceeds the target", () => {
    const state = {
        personality: [{ category: "", text: "開朗樂觀" }],
        conduct: [{ category: "", text: "樂於助人" }],
        learning: [
            { category: "中文", text: "閱讀理解力強" },
            { category: "數學", text: "計算準確度高" }
        ],
        improvement: [{ category: "學習習慣", text: "計算或抄寫粗心" }],
        custom: {}
    };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const snapshot = { state, name: "", grade: "primary", mode: "report", target: "25-35" };
    for (let version = 0; version < 3; version++) {
        const text = makeComment(snapshot, version, 0, makeChoices(state), offsets);
        assert.ok(shortLength(text) > 35, text);
        assert.ok(text.includes("中文") && text.includes("數學"), text);
    }
});

test("longer reports select fitting sentence variants without dropping observations", () => {
    const state = {
        personality: [{ category: "", text: "開朗樂觀" }, { category: "", text: "溫和有禮" }],
        conduct: [{ category: "", text: "樂於助人" }, { category: "", text: "認真負責" }],
        learning: [
            { category: "中文", text: "閱讀理解力強" },
            { category: "數學", text: "計算準確度高" },
            { category: "數學", text: "邏輯思維敏捷" }
        ],
        improvement: [
            { category: "學習習慣", text: "計算或抄寫粗心" },
            { category: "課堂專注與紀律", text: "上課容易分心走神" }
        ],
        custom: {}
    };
    const offsets = Object.fromEntries(Object.keys(synonymPools).map(key => [key, 0]));
    const choices = makeChoices(state);
    for (const [target, min, max] of [["50-65", 50, 65], ["100-120", 100, 120]]) {
        const snapshot = { state, name: "", grade: "primary", mode: "report", target };
        for (let version = 0; version < 3; version++) {
            const text = makeComment(snapshot, version, 0, choices, offsets);
            if (target === "100-120") assert.ok(shortLength(text) >= min && shortLength(text) <= max, `${target}: ${text}`);
            assert.ok(text.includes("中文") && text.includes("數學"), text);
            assert.ok(/覆核|檢查/.test(text) && /專心|專注/.test(text), text);
            const variations = new Set(Array.from({ length: 6 }, (_, revision) =>
                makeComment(snapshot, version, revision, choices, offsets)
            ));
            assert.ok(variations.size >= 5, `${target}: ${version}`);
        }
    }
    const detailed = {
        ...state,
        personality: [...state.personality, { category: "", text: "誠實守信" }],
        conduct: [...state.conduct, { category: "", text: "守時守紀" }],
        improvement: [...state.improvement, { category: "學習習慣", text: "欠交或遲交功課" }]
    };
    const snapshot = { state: detailed, name: "", grade: "primary", mode: "report", target: "150-180" };
    const detailedChoices = makeChoices(detailed);
    for (let version = 0; version < 3; version++) {
        const text = makeComment(snapshot, version, 0, detailedChoices, offsets);
        assert.ok(shortLength(text) >= 150 && shortLength(text) <= 180, text);
        assert.ok(text.includes("中文") && text.includes("數學"), text);
        assert.ok(/覆核|檢查/.test(text) && /專心|專注/.test(text) && /功課|作業/.test(text), text);
    }
});
