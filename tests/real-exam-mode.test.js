const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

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
