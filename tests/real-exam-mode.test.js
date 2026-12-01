const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const bank = JSON.parse(fs.readFileSync(path.join(root, 'data/cet6-real-questions.json'), 'utf8'));
const serviceWorker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('includes the compiled real CET-6 translation question bank', () => {
  assert.equal(bank.stats.examSessions, 13);
  assert.equal(bank.stats.papers, 39);
  assert.equal(bank.stats.sentenceQuestions, 206);
  assert.equal(bank.examSessions.length, 13);
  assert.ok(bank.examSessions.every(session => session.papers.length === 3));
  assert.ok(bank.examSessions.flatMap(session => session.papers)
    .every(paper => paper.originalText && paper.sourceUrl && paper.sentences.length));
});

test('offers AI and real-exam modes with exam, paper and sentence selection', () => {
  for (const id of [
    'btnModeAI', 'btnModeReal', 'realExamSelect', 'realPaperSelect',
    'realScopeSelect', 'realSentenceSelect', 'btnLoadRealQuestion'
  ]) assert.match(html, new RegExp('id="' + id + '"'));
  assert.match(html, /function setPracticeMode\(mode\)/);
  assert.match(html, /async function loadRealQuestion\(\)/);
  assert.match(html, /option value="passage"/);
  assert.match(html, /option value="random-sentence"/);
  assert.match(html, /option value="specific-sentence"/);
});

test('labels AI-generated references as non-official and retains source metadata', () => {
  assert.match(html, /AI 参考译文（非官方）/);
  assert.match(html, /referenceKind: curTopic\.sourceType === 'real' \? 'AI生成（非官方）'/);
  assert.match(html, /sourceUrl: curTopic\.sourceUrl/);
  assert.match(html, /examDate: curTopic\.examDate/);
  assert.match(html, /paperLabel: curTopic\.paperLabel/);
  assert.match(html, /sentenceId: curTopic\.sentenceId/);
});

test('caches the question bank in the PWA shell for offline use', () => {
  assert.match(serviceWorker, /cet6-master-shell-v2/);
  assert.match(serviceWorker, /\.\/data\/cet6-real-questions\.json/);
});

test('avoids recently generated AI questions using local history and similarity checks', async () => {
  assert.match(html, /const AI_TOPIC_HISTORY_KEY = 'cet6_ai_topic_history_v1'/);
  assert.match(html, /async function getRecentAIExclusionHistory\(\)/);
  assert.match(html, /isSimilarToRecentAITopic\(generatedChinese, exclusions\)/);
  assert.match(html, /attempt < 2/);
  assert.match(html, /recentAITopics: getRecentAITopicHistory\(\)/);
  assert.match(html, /setRecentAITopicHistory\(Array\.isArray\(data\.recentAITopics\)/);

  const start = html.indexOf('function getRecentAITopicHistory()');
  const end = html.indexOf('async function fetchTopic()', start);
  assert.ok(start >= 0 && end > start, 'AI topic history helpers should be present');
  const helperSource = html.slice(start, end);
  const storage = new Map();
  const context = {
    AI_TOPIC_HISTORY_KEY: 'cet6_ai_topic_history_v1',
    AI_TOPIC_HISTORY_LIMIT: 40,
    AI_TOPIC_PROMPT_LIMIT: 12,
    Date,
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value)
    },
    dbGetAll: async () => [{
      chinese: '城市公共图书馆通过数字化服务满足市民多样化的阅读需求。',
      topic: '公共文化服务',
      sourceType: 'ai',
      createdAt: 100
    }]
  };
  vm.createContext(context);
  vm.runInContext(helperSource, context);

  const previous = '随着生活节奏不断加快，人们越来越意识到平衡工作与生活的重要性。';
  const nearDuplicate = '随着生活节奏不断加快，人们日益意识到平衡工作与生活的重要性。';
  assert.equal(context.getAITopicSimilarity(previous, previous), 1);
  assert.ok(context.isSimilarToRecentAITopic(nearDuplicate, [{ chinese: previous }]));
  assert.ok(!context.isSimilarToRecentAITopic(
    '乡村旅游的发展为当地居民创造了新的就业机会。',
    [{ chinese: previous }]
  ));

  context.rememberAITopic({ chinese: previous, topic: '健康与生活', sourceType: 'ai' });
  const saved = JSON.parse(storage.get('cet6_ai_topic_history_v1'));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].chinese, previous);

  const exclusions = await context.getRecentAIExclusionHistory();
  assert.equal(exclusions.length, 2);
  assert.ok(exclusions.some(item => item.chinese === previous));
  assert.ok(exclusions.some(item => item.chinese.includes('公共图书馆')));
});

test('keeps landscape tablet question actions visible without clipping', () => {
  const landscapeStart = html.indexOf('@media (orientation: landscape) and (min-width: 900px)');
  const landscapeEnd = html.indexOf('</style>', landscapeStart);
  assert.ok(landscapeStart >= 0 && landscapeEnd > landscapeStart);
  const landscapeCss = html.slice(landscapeStart, landscapeEnd);
  assert.match(landscapeCss, /grid-template-rows:\\s*minmax\\(390px, auto\\)\\s+minmax\\(180px, auto\\)/);
  assert.match(landscapeCss, /height:\\s*auto/);
  assert.match(landscapeCss, /#topicCard[\\s\\S]*overflow:\\s*visible/);
  assert.match(landscapeCss, /height:\\s*clamp\\(112px, 16dvh, 160px\\)/);
  assert.match(landscapeCss, /#topicCard \\.topic-actions[\\s\\S]*flex-wrap:\\s*wrap/);
  assert.match(html, /id="btnLoadRealQuestion"/);
  assert.match(html, /id="btnConfirmTopic"/);
});
