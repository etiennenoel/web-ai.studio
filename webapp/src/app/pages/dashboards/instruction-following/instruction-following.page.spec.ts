import {CUSTOM_ELEMENTS_SCHEMA, NO_ERRORS_SCHEMA, PLATFORM_ID} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {ActivatedRoute, Router} from '@angular/router';
import {of} from 'rxjs';

import {InstructionFollowingDataset} from './interfaces/instruction-following.interface';
import {InstructionFollowingPage} from './instruction-following.page';
import {InstructionFollowingDatasetService} from './services/instruction-following-dataset.service';

describe('InstructionFollowingPage', () => {
  let component: InstructionFollowingPage;
  let fixture: ComponentFixture<InstructionFollowingPage>;

  const mockDataset: InstructionFollowingDataset = {
    metadata: {
      updatedAt: '2026-12-04',
      version: '1.16.0',
      notes: 'Test dataset',
    },
    presets: [
      {
        id: 'gemma-4-vs-gemini',
        label: 'Gemma 4 vs Gemini',
        group: 'comparison',
        cols: [
          'gemma-4-12b',
          'gemini-4-carbon',
          'gemini-4-hydrogen',
          'gemini-4-neon',
          'gemini-3.8-flash',
          'gemini-3.6-flash',
        ],
        rows: ['ifbench', 'multichallenge'],
      },
    ],
    models: [
      {
        id: 'gemma-4-12b',
        name: 'Gemma 4 12B',
        provider: 'Google',
        family: 'gemma-4',
        deployment: 'local',
        paramsShort: '12B Dense',
        paramsDetail: '12B Dense',
        releasedLabel: 'Jun 2026',
        releasedYear: 2026.42,
        scores: {ifeval: 97.2, ifbench: 74.0, ifbenchFast: 42.7, multichallenge: 54.0},
        sources: {
          ifeval: 'arXiv:2607.02770',
          ifbench: 'arXiv:2607.02770',
          ifbenchFast: 'Local IFBench (300)',
          multichallenge: 'Public Split (rounded)',
        },
      },
      {
        id: 'gemma-4-e4b',
        name: 'Gemma 4 E4B',
        provider: 'Google',
        family: 'gemma-4',
        deployment: 'local',
        paramsShort: '8B (4.5B)',
        paramsDetail: '8B · 4.5B eff',
        releasedLabel: 'Apr 2026',
        releasedYear: 2026.25,
        scores: {ifeval: 96.7, ifbench: 44.2, ifbenchFast: 39.3, multichallenge: 43.2},
        sources: {
          ifeval: 'arXiv:2607.02770',
          ifbench: 'AA (TR: 44.0)',
          ifbenchFast: 'Local IFBench (300)',
          multichallenge: 'Scale Labs',
        },
      },
      {
        id: 'gemma-4-e2b',
        name: 'Gemma 4 E2B',
        provider: 'Google',
        family: 'gemma-4',
        deployment: 'local',
        paramsShort: '5.1B (2.3B)',
        paramsDetail: '5.1B · 2.3B eff',
        releasedLabel: 'Apr 2026',
        releasedYear: 2026.25,
        scores: {ifeval: 94.6, ifbench: 38.0, ifbenchFast: 33.3, multichallenge: 36.0},
        sources: {
          ifeval: 'arXiv:2607.02770',
          ifbench: 'AA / BenchLM',
          ifbenchFast: 'Local IFBench (300)',
          multichallenge: 'Scale Labs',
        },
      },
      {
        id: 'gemma-3n-e4b',
        name: 'Gemma 3n E4B',
        provider: 'Google',
        family: 'gemma-3',
        deployment: 'local',
        paramsShort: '8B (4B)',
        paramsDetail: '8B · 4B eff · 2025',
        releasedLabel: 'Jun 2025',
        releasedYear: 2025.48,
        scores: {ifeval: null, ifbench: 28.3, ifbenchFast: 28.3, multichallenge: null},
        sources: {
          ifbench: 'Local IFBench (300)',
          ifbenchFast: 'Local IFBench (300)',
        },
      },
      {
        id: 'gemma-3n-e2b',
        name: 'Gemma 3n E2B',
        provider: 'Google',
        family: 'gemma-3',
        deployment: 'local',
        paramsShort: '5B (2B)',
        paramsDetail: '5B · 2B eff · 2025',
        releasedLabel: 'Jun 2025',
        releasedYear: 2025.48,
        scores: {ifeval: null, ifbench: 23.0, ifbenchFast: 23.0, multichallenge: null},
        sources: {
          ifbench: 'Local IFBench (300)',
          ifbenchFast: 'Local IFBench (300)',
        },
      },
      {
        id: 'gemma-3-270m',
        name: 'Gemma 3 270M',
        provider: 'Google',
        family: 'gemma-3',
        deployment: 'local',
        paramsShort: '270M Dense',
        paramsDetail: '270M Dense · 2025',
        releasedLabel: 'Aug 2025',
        releasedYear: 2025.6,
        scores: {ifeval: 51.2, ifbench: 16.0, ifbenchFast: 16.0, multichallenge: 10.0},
        sources: {
          ifeval: 'Google',
          ifbench: 'Local IFBench (300)',
          ifbenchFast: 'Local IFBench (300)',
          multichallenge: 'Public Split (rounded)',
        },
      },
      {
        id: 'gemini-4-carbon',
        name: 'Gemini 4 Carbon',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · Medium / Low',
        releasedLabel: 'Nov 2026',
        releasedYear: 2026.86,
        scores: {ifeval: null, ifbench: 84.0, ifbenchFast: 63.3, multichallenge: 85.9},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
          ifbenchFast: 'Gemini API IFBench (300)',
          multichallenge: 'Scale Labs',
        },
      },
      {
        id: 'gemini-4-hydrogen',
        name: 'Gemini 4 Hydrogen',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · High / Low',
        releasedLabel: 'Nov 2026',
        releasedYear: 2026.86,
        scores: {ifeval: null, ifbench: 81.7, ifbenchFast: 79.3, multichallenge: 80.6},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
          ifbenchFast: 'Gemini API IFBench (300)',
          multichallenge: 'Scale Labs',
        },
      },
      {
        id: 'gemini-4-neon',
        name: 'Gemini 4 Neon',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · High / Low',
        releasedLabel: 'Nov 2026',
        releasedYear: 2026.88,
        scores: {ifeval: null, ifbench: 83.0, ifbenchFast: 84.0, multichallenge: null},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
          ifbenchFast: 'Gemini API IFBench (300)',
        },
      },
      {
        id: 'gemini-3.8-flash',
        name: 'Gemini 3.8 Flash',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · Medium / Low',
        releasedLabel: 'Sep 2026',
        releasedYear: 2026.67,
        scores: {ifeval: null, ifbench: 83.0, ifbenchFast: 67.3, multichallenge: null},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
          ifbenchFast: 'Gemini API IFBench (300)',
        },
      },
      {
        id: 'gemini-3.6-flash',
        name: 'Gemini 3.6 Flash',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · Medium / Minimal',
        releasedLabel: 'Jul 2026',
        releasedYear: 2026.55,
        scores: {ifeval: null, ifbench: 77.0, ifbenchFast: 47.3, multichallenge: null},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
          ifbenchFast: 'Gemini API IFBench (300)',
        },
      },
      {
        id: 'gemini-3.5-flash',
        name: 'Gemini 3.5 Flash',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · High / Minimal',
        releasedLabel: 'May 2026',
        releasedYear: 2026.38,
        scores: {ifeval: null, ifbench: 76.3, ifbenchFast: 47.3, multichallenge: null},
        sources: {
          ifbench: 'AA',
          ifbenchFast: 'AA',
        },
      },
      {
        id: 'gemini-3.5-flash-lite',
        name: 'Gemini 3.5 Flash-Lite',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · Minimal (default)',
        releasedLabel: 'Jul 2026',
        releasedYear: 2026.55,
        scores: {ifeval: null, ifbench: null, ifbenchFast: 47.3, multichallenge: null},
        sources: {
          ifbenchFast: 'Gemini API IFBench (300)',
        },
      },
    ],
    lineages: [
      {
        id: 'gemma-4-12b',
        title: 'Gemma 4 12B',
        subtitle: '12B Dense',
        shortMeta: 'from Gemma 3 12B',
        dumbbellSub: '3 12B → 4 12B',
        points: [
          {year: 2025.2, score: 36.7, label: 'Gemma 3 12B', date: 'Mar 2025'},
          {year: 2026.42, score: 74.0, label: 'Gemma 4 12B', date: 'Jun 2026'},
        ],
      },
    ],
    benchmarkLineages: {
      ifbenchFast: [],
      ifeval: [],
      multichallenge: [],
    },
    defaultTrackedLineages: ['gemma-4-12b'],
    serverTargets: {
      ifbench: [
        {id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', score: 84.0, estimated: false},
        {id: 'gemini-4-neon', name: 'Gemini 4 Neon', score: 83.0, estimated: false},
        {id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', score: 83.0, estimated: false},
        {id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', score: 81.7, estimated: false},
        {id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash', score: 77.0, estimated: false},
        {id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', score: 76.3, estimated: false},
      ],
      ifbenchFast: [
        {id: 'gemini-4-neon', name: 'Gemini 4 Neon (Low)', score: 84.0, estimated: false},
        {id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen (Low)', score: 79.3, estimated: false},
        {id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash (Low)', score: 67.3, estimated: false},
        {id: 'gemini-4-carbon', name: 'Gemini 4 Carbon (Low)', score: 63.3, estimated: false},
        {id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash (Fast)', score: 47.3, estimated: false},
        {id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash (Fast)', score: 47.3, estimated: false},
        {
          id: 'gemini-3.5-flash-lite',
          name: 'Gemini 3.5 Flash-Lite (Fast)',
          score: 47.3,
          estimated: false,
        },
      ],
      ifeval: [],
      multichallenge: [
        {id: 'gemini-4-carbon', name: 'Gemini 4 Carbon', score: 85.9, estimated: false},
        {id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', score: 80.6, estimated: false},
      ],
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [InstructionFollowingPage],
      providers: [
        {
          provide: InstructionFollowingDatasetService,
          useValue: {load: () => of(mockDataset)},
        },
        {
          provide: ActivatedRoute,
          useValue: {snapshot: {queryParams: {}}},
        },
        {
          provide: Router,
          useValue: {navigate: jasmine.createSpy('navigate').and.resolveTo(true)},
        },
        {provide: PLATFORM_ID, useValue: 'browser'},
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA, NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(InstructionFollowingPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('groups Gemini 4 and Gemini 3.x Flash models into Gemini sections across model and Target Server pickers', () => {
    const geminiDropdown = component.globalFamilyDropdowns.find(g => g.familyId === 'gemini');
    expect(geminiDropdown).toBeDefined();
    expect(geminiDropdown!.sections.map(s => s.sectionId)).toEqual([
      'gemini-4',
      'gemini-3.8',
      'gemini-3.6',
      'gemini-3.5',
    ]);
    expect(
      geminiDropdown!.sections.find(s => s.sectionId === 'gemini-4')!.options.map(o => o.id)
    ).toEqual(['gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-neon']);
    expect(
      geminiDropdown!.sections.find(s => s.sectionId === 'gemini-3.8')!.options.map(o => o.id)
    ).toEqual(['gemini-3.8-flash']);
    expect(
      geminiDropdown!.sections.find(s => s.sectionId === 'gemini-3.6')!.options.map(o => o.id)
    ).toEqual(['gemini-3.6-flash']);
    expect(
      geminiDropdown!.sections.find(s => s.sectionId === 'gemini-3.5')!.options.map(o => o.id)
    ).toEqual(['gemini-3.5-flash', 'gemini-3.5-flash-lite']);

    // Verify Target Server picker puts all Gemini targets under Gemini without leaking to Other
    const targetGemini = component.forecastTargetFamilyGroups.find(g => g.familyId === 'gemini');
    const targetOther = component.forecastTargetFamilyGroups.find(g => g.familyId === 'other');
    expect(targetGemini).toBeDefined();
    expect(targetOther).toBeUndefined();
    expect(targetGemini!.sections.map(s => s.sectionId)).toEqual([
      'gemini-4',
      'gemini-3.8',
      'gemini-3.6',
      'gemini-3.5',
    ]);
    expect(
      targetGemini!.sections.find(s => s.sectionId === 'gemini-4')!.options.map(o => o.id)
    ).toEqual(['gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-neon']);
  });

  it('resolves exact per-run Gemini API IFBench citations across default thinking and Fast / Low modes', () => {
    const ifbenchRow = component.matrixRows.find(r => r.meta.key === 'ifbench');
    expect(ifbenchRow).toBeDefined();

    const carbonCell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-4-carbon');
    const hydrogenCell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-4-hydrogen');
    const neonCell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-4-neon');
    const flash38Cell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-3.8-flash');
    const flash36Cell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-3.6-flash');

    expect(carbonCell?.formatted).toBe('84.0%');
    expect(carbonCell?.isWinner).toBeTrue();
    expect(carbonCell?.citation?.id).toBe('etienne-gemini-ifbench-carbon-medium');
    expect(carbonCell?.citation?.isAuthorRun).toBeTrue();
    expect(carbonCell?.citation?.detail).toContain('allenai/IFBench');
    expect(carbonCell?.citation?.detail).toContain('max_output_tokens=65536');
    expect(carbonCell?.citation?.detail).toContain('seed=42');
    expect(carbonCell?.citation?.detail).toContain('4,373 thought toks/prompt');
    expect(carbonCell?.citation?.detail).toContain('safety block');

    expect(hydrogenCell?.citation?.id).toBe('etienne-gemini-ifbench-hydrogen-high');
    expect(hydrogenCell?.citation?.detail).toContain('5,725 thought toks/prompt');
    expect(neonCell?.citation?.id).toBe('etienne-gemini-ifbench-neon-high');
    expect(neonCell?.citation?.detail).toContain('7,110 thought toks/prompt');
    expect(flash38Cell?.citation?.id).toBe('etienne-gemini-ifbench-38flash-medium');
    expect(flash38Cell?.citation?.detail).toContain('3,981 thought toks/prompt');
    expect(flash36Cell?.citation?.id).toBe('etienne-gemini-ifbench-36flash-medium');
    expect(flash36Cell?.citation?.detail).toContain('3,761 thought toks/prompt');

    // Selecting gemini-3.5-flash-lite enables IFBench (Fast / Low) and populates all 6 fast/low Gemini runs
    component.toggleModel('gemini-3.5-flash-lite');
    expect(component.state.rows).toContain('ifbenchFast');

    const fastRow = component.matrixRows.find(r => r.meta.key === 'ifbenchFast');
    expect(fastRow?.meta.title).toBe('IFBench (Fast / Low)');

    const neonLowCell = fastRow?.cells.find(c => c.modelId === 'gemini-4-neon');
    const hydrogenLowCell = fastRow?.cells.find(c => c.modelId === 'gemini-4-hydrogen');
    const carbonLowCell = fastRow?.cells.find(c => c.modelId === 'gemini-4-carbon');
    const flash38LowCell = fastRow?.cells.find(c => c.modelId === 'gemini-3.8-flash');
    const flash36MinCell = fastRow?.cells.find(c => c.modelId === 'gemini-3.6-flash');
    const flashLiteCell = fastRow?.cells.find(c => c.modelId === 'gemini-3.5-flash-lite');

    expect(neonLowCell?.formatted).toBe('84.0%');
    expect(neonLowCell?.isWinner).toBeTrue();
    expect(neonLowCell?.citation?.id).toBe('etienne-gemini-ifbench-neon-low');
    expect(neonLowCell?.citation?.detail).toContain('2,020 thought toks/prompt');
    expect(neonLowCell?.citation?.detail).toContain('outperforms high');

    expect(hydrogenLowCell?.formatted).toBe('79.3%');
    expect(hydrogenLowCell?.citation?.id).toBe('etienne-gemini-ifbench-hydrogen-low');
    expect(hydrogenLowCell?.citation?.detail).toContain('1,530 thought toks/prompt');

    expect(carbonLowCell?.formatted).toBe('63.3%');
    expect(carbonLowCell?.citation?.id).toBe('etienne-gemini-ifbench-carbon-low');
    expect(carbonLowCell?.citation?.detail).toContain('42 thought toks/prompt');
    expect(carbonLowCell?.citation?.detail).toContain('2 safety blocks');

    expect(flash38LowCell?.formatted).toBe('67.3%');
    expect(flash38LowCell?.citation?.id).toBe('etienne-gemini-ifbench-38flash-low');
    expect(flash38LowCell?.citation?.detail).toContain('837 thought toks/prompt');

    expect(flash36MinCell?.formatted).toBe('47.3%');
    expect(flash36MinCell?.citation?.id).toBe('etienne-gemini-ifbench-36flash-minimal');
    expect(flash36MinCell?.citation?.detail).toContain('thinking_level="minimal"');
    expect(flash36MinCell?.citation?.detail).toContain('0 thought toks/prompt');

    expect(flashLiteCell?.formatted).toBe('47.3%');
    expect(flashLiteCell?.citation?.id).toBe('etienne-gemini-ifbench-35flashlite-minimal');
    expect(flashLiteCell?.citation?.detail).toContain('thinking_level="minimal"');
    expect(flashLiteCell?.citation?.detail).toContain('0 thought toks/prompt');

    // Target Server picker includes gemini-3.5-flash-lite under Gemini 3.5 and all 3 Gemini 4 Fast/Low scores
    const targetGemini = component.forecastTargetFamilyGroups.find(g => g.familyId === 'gemini');
    const targetGemini35 = targetGemini?.sections.find(s => s.sectionId === 'gemini-3.5');
    expect(targetGemini35?.options.map(o => o.id)).toContain('gemini-3.5-flash-lite');

    const carbonTarget = targetGemini?.sections
      .find(s => s.sectionId === 'gemini-4')
      ?.options.find(o => o.id === 'gemini-4-carbon');
    expect(carbonTarget?.benchmarkScores.map(b => `${b.benchmark}:${b.score}`)).toEqual([
      'ifbench:84',
      'ifbenchFast:63.3',
      'multichallenge:85.9',
    ]);
  });

  it('groups Gemma 3n into its own section and resolves Local BF16 IFBench citations across Gemma 3 270M, 3n, and 4 Fast', () => {
    const gemmaDropdown = component.globalFamilyDropdowns.find(g => g.familyId === 'gemma');
    expect(gemmaDropdown).toBeDefined();
    expect(gemmaDropdown!.sections.map(s => s.sectionId)).toEqual([
      'gemma-4',
      'gemma-3n',
      'gemma-3',
    ]);
    expect(
      gemmaDropdown!.sections.find(s => s.sectionId === 'gemma-3n')!.options.map(o => o.id)
    ).toEqual(['gemma-3n-e4b', 'gemma-3n-e2b']);
    expect(
      gemmaDropdown!.sections.find(s => s.sectionId === 'gemma-3')!.options.map(o => o.id)
    ).toEqual(['gemma-3-270m']);

    component.applyQuickSelection('gemma-all');
    component.enableForecastBenchmark('ifbenchFast');

    const ifbenchRow = component.matrixRows.find(r => r.meta.key === 'ifbench');
    const fastRow = component.matrixRows.find(r => r.meta.key === 'ifbenchFast');
    expect(ifbenchRow).toBeDefined();
    expect(fastRow).toBeDefined();

    // Gemma 4 keeps thinking sources on ifbench while resolving Local BF16 author-run on ifbenchFast
    const g4_12b_think = ifbenchRow!.cells.find(c => c.modelId === 'gemma-4-12b');
    const g4_12b_fast = fastRow!.cells.find(c => c.modelId === 'gemma-4-12b');
    const g4_e4b_fast = fastRow!.cells.find(c => c.modelId === 'gemma-4-e4b');
    const g4_e2b_fast = fastRow!.cells.find(c => c.modelId === 'gemma-4-e2b');
    expect(g4_12b_think?.citation?.id).toBe('arxiv-gemma4');
    expect(g4_12b_fast?.formatted).toBe('42.7%');
    expect(g4_12b_fast?.citation?.id).toBe('etienne-ifbench');
    expect(g4_12b_fast?.citation?.isAuthorRun).toBeTrue();
    expect(g4_12b_fast?.citation?.detail).toContain('Local BF16');
    expect(g4_e4b_fast?.formatted).toBe('39.3%');
    expect(g4_e4b_fast?.citation?.id).toBe('etienne-ifbench');
    expect(g4_e2b_fast?.formatted).toBe('33.3%');
    expect(g4_e2b_fast?.citation?.id).toBe('etienne-ifbench');

    // Gemma 3n E4B/E2B and Gemma 3 270M resolve Local BF16 on both ifbench and ifbenchFast
    for (const [id, expected] of [
      ['gemma-3n-e4b', '28.3%'],
      ['gemma-3n-e2b', '23.0%'],
      ['gemma-3-270m', '16.0%'],
    ] as const) {
      const thinkCell = ifbenchRow!.cells.find(c => c.modelId === id);
      const fastCell = fastRow!.cells.find(c => c.modelId === id);
      expect(thinkCell?.formatted).toBe(expected);
      expect(thinkCell?.citation?.id).toBe('etienne-ifbench');
      expect(fastCell?.formatted).toBe(expected);
      expect(fastCell?.citation?.id).toBe('etienne-ifbench');
    }
  });

  it('renders the active benchmark color legend directly above the forecast graphs', () => {
    const el = fixture.nativeElement as HTMLElement;
    const legend = el.querySelector('[data-testid="forecast-benchmark-legend"]');
    expect(legend).not.toBeNull();

    const dots = Array.from(legend!.querySelectorAll('.if-bench-dot')).map(node =>
      node.getAttribute('data-bench')
    );
    expect(dots).toEqual(['ifbench', 'multichallenge']);
    expect(legend!.textContent).toContain('IFBench (Thinking)');
    expect(legend!.textContent).toContain('MultiChallenge');

    // Enabling IFBench (Fast) and IFEval immediately updates the forecast color legend
    component.toggleMatrixRow('ifbenchFast');
    component.toggleMatrixRow('ifeval');
    fixture.detectChanges();

    const updatedDots = Array.from(
      el.querySelectorAll('[data-testid="forecast-benchmark-legend"] .if-bench-dot')
    ).map(node => node.getAttribute('data-bench'));
    expect(updatedDots).toEqual(['ifbench', 'ifbenchFast', 'ifeval', 'multichallenge']);
    expect(
      el.querySelector('[data-testid="forecast-benchmark-legend"]')?.textContent
    ).toContain('(verified only)');
  });
});
