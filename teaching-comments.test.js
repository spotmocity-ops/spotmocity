const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "teaching-comments.html"), "utf8");
const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const exposed = script.replace(
    /    render\(\);\s*\}\)\(\);\s*$/,
    "    globalThis.generator = { data, phrases, advicePhrases, synonymPools, sections, makeChoices, makeComment };\n})();"
);
assert.notEqual(exposed, script, "Could not expose the generator for testing");
const element = { addEventListener() {} };
const context = { document: { getElementById: () => element } };
vm.runInNewContext(exposed, context);
const { data, phrases, advicePhrases, synonymPools, sections, makeChoices, makeComment } = context.generator;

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

test("each learning and improvement category contains six to eight options", () => {
    for (const [grade, options] of Object.entries(data)) {
        for (const section of ["learning", "improvement"]) {
            for (const [category, labels] of Object.entries(options[section])) {
                assert.ok(labels.length >= 6 && labels.length <= 8, `${grade} ${section} ${category}: ${labels.length}`);
                assert.equal(new Set(labels).size, labels.length, `${grade} ${category}`);
            }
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
                assert.ok(text.includes(advicePhrases[label][choices.improvement[0][version]]), label);
                assert.ok(!text.includes(label), label);
            }
        }
    }
});

test("three cards use distinct wording for every selected label in section order", () => {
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
            const bank = section.key === "improvement" ? advicePhrases : phrases;
            const assigned = Array.from(choices[section.key][index]);
            assert.equal(new Set(assigned).size, 3, item.text);
            comments.forEach((text, version) => assert.ok(text.includes(bank[item.text][assigned[version]]), item.text));
        }
    }
    comments.forEach(text => {
        const [personality, conduct, learning, improvement] = text.split("。");
        assert.ok(personality.startsWith("測試學生") && personality.includes("，同時"));
        assert.ok(!conduct.includes("測試學生"));
        assert.ok(learning.includes("中文") && learning.includes("數學") && learning.includes("，同時"));
        assert.ok(improvement.includes("；同時，"));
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
                assert.equal(endings.filter(ending => comment.endsWith(ending)).length, 1);
                if (grade === "kindergarten") assert.doesNotMatch(comment, /畫卷|添上一抹亮色|留下筆觸|成長的足跡/);
            }
        }
    }
});
