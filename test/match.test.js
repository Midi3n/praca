import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreJob, rankJobs, skillGaps, norm } from '../lib/match.js';
import { SAMPLE_JOBS } from '../lib/sample-jobs.js';
import { offlineReport, offlinePlan, topRiasec } from '../lib/advisor.js';

const profile = {
  country: 'Polska', yearsExperience: 6, currentRole: 'Frontend Developer',
  targetRoles: ['Senior Frontend Developer'], hardSkills: ['React', 'TypeScript', 'JavaScript', 'CSS'],
  tools: ['Git'], employmentTypes: ['full_time', 'contract'], salaryMin: 200000, salaryCurrency: 'PLN',
  languages: [{ lang: 'angielski', level: 'C1' }], riasec: { I: 4.5, A: 4, R: 2, S: 3, E: 2.5, C: 3 },
};

test('norm usuwa polskie znaki', () => {
  assert.equal(norm('Łódź Żółw'), 'lodz zolw');
});

test('najlepiej dopasowana oferta jest na górze', () => {
  const ranked = rankJobs(SAMPLE_JOBS, profile);
  assert.equal(ranked[0].id, 'demo-1');
  assert.ok(ranked[0].match.score >= 80, `score ${ranked[0].match.score}`);
});

test('oferta tylko dla USA jest oznaczona i obniżona', () => {
  const us = SAMPLE_JOBS.find((j) => j.id === 'demo-5');
  const m = scoreJob(us, profile);
  assert.ok(m.warnings.some((w) => w.startsWith('Ograniczenie lokalizacji')));
  assert.ok(m.score < 40);
});

test('ogłoszenie po niemiecku dostaje karę bez znajomości niemieckiego', () => {
  const de = { id: 'x', title: 'Frontend Developer', tags: ['react'], location: 'Berlin', description: 'Wir suchen dich und deine Erfahrung mit React. Deine Aufgaben: Sie arbeiten mit uns, für eine Firma bei der wir eine Kenntnisse haben und Erfahrung.'.repeat(2) };
  const m = scoreJob(de, profile);
  assert.ok(m.warnings.some((w) => w.includes('niemiecku')));
});

test('luki kompetencyjne nie zawierają posiadanych umiejętności', () => {
  const gaps = skillGaps(rankJobs(SAMPLE_JOBS, profile), profile);
  assert.ok(gaps.length > 0);
  assert.ok(!gaps.some((g) => g.skill === 'react'));
});

test('raport i plan offline generują się', () => {
  assert.equal(topRiasec(profile.riasec)[0].code, 'I');
  assert.match(offlineReport(profile, []), /Badawczy/);
  assert.match(offlinePlan(profile, [{ skill: 'jest', count: 3 }]), /- \[ \] .*jest/);
});
