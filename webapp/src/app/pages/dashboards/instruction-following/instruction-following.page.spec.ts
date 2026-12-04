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
      version: '1.15.0',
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
        paramsDetail: 'Cloud · High',
        releasedLabel: 'Nov 2026',
        releasedYear: 2026.86,
        scores: {ifeval: null, ifbench: 84.0, ifbenchFast: null, multichallenge: 85.9},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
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
        paramsDetail: 'Cloud · Fast',
        releasedLabel: 'Nov 2026',
        releasedYear: 2026.86,
        scores: {ifeval: null, ifbench: 81.7, ifbenchFast: null, multichallenge: 80.6},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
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
        paramsDetail: 'Cloud · Balanced (Audio MC #1)',
        releasedLabel: 'Nov 2026',
        releasedYear: 2026.88,
        scores: {ifeval: null, ifbench: 83.0, ifbenchFast: null, multichallenge: null},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
        },
      },
      {
        id: 'gemini-3.8-flash',
        name: 'Gemini 3.8 Flash',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · Medium (default)',
        releasedLabel: 'Sep 2026',
        releasedYear: 2026.67,
        scores: {ifeval: null, ifbench: 83.0, ifbenchFast: null, multichallenge: null},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
        },
      },
      {
        id: 'gemini-3.6-flash',
        name: 'Gemini 3.6 Flash',
        provider: 'Google',
        family: 'gemini',
        deployment: 'server',
        paramsShort: 'Cloud',
        paramsDetail: 'Cloud · Medium (default)',
        releasedLabel: 'Jul 2026',
        releasedYear: 2026.55,
        scores: {ifeval: null, ifbench: 77.0, ifbenchFast: null, multichallenge: null},
        sources: {
          ifbench: 'Gemini API IFBench (300)',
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
        {id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash (Fast)', score: 47.3, estimated: false},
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

  it('resolves distinct first-party Gemini API IFBench citations including Carbon safety-refusal and Flash-Lite minimal notes', () => {
    const ifbenchRow = component.matrixRows.find(r => r.meta.key === 'ifbench');
    expect(ifbenchRow).toBeDefined();

    const carbonCell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-4-carbon');
    const hydrogenCell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-4-hydrogen');
    const neonCell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-4-neon');
    const flash38Cell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-3.8-flash');
    const flash36Cell = ifbenchRow!.cells.find(c => c.modelId === 'gemini-3.6-flash');

    expect(carbonCell?.formatted).toBe('84.0%');
    expect(carbonCell?.isWinner).toBeTrue();
    expect(carbonCell?.citation?.id).toBe('etienne-gemini-ifbench-carbon');
    expect(carbonCell?.citation?.isAuthorRun).toBeTrue();
    expect(carbonCell?.citation?.detail).toContain('safety filter refusal');
    expect(carbonCell?.citation?.detail).toContain('google-genai 3.7.0');
    expect(carbonCell?.citation?.detail).toContain('65536');
    expect(carbonCell?.citation?.detail).toContain('Dec 3–4, 2026');

    expect(hydrogenCell?.citation?.id).toBe('etienne-gemini-ifbench');
    expect(neonCell?.citation?.id).toBe('etienne-gemini-ifbench');
    expect(flash38Cell?.citation?.id).toBe('etienne-gemini-ifbench');
    expect(flash36Cell?.citation?.id).toBe('etienne-gemini-ifbench');
    expect(hydrogenCell?.citation?.index).toBe(flash38Cell?.citation?.index);
    expect(carbonCell?.citation?.index).not.toBe(hydrogenCell?.citation?.index);

    // Selecting gemini-3.5-flash-lite enables ifbenchFast and resolves the minimal/0-thought citation
    component.toggleModel('gemini-3.5-flash-lite');
    expect(component.state.rows).toContain('ifbenchFast');

    const fastRow = component.matrixRows.find(r => r.meta.key === 'ifbenchFast');
    const flashLiteCell = fastRow?.cells.find(c => c.modelId === 'gemini-3.5-flash-lite');
    expect(flashLiteCell?.formatted).toBe('47.3%');
    expect(flashLiteCell?.citation?.id).toBe('etienne-gemini-ifbench-fast');
    expect(flashLiteCell?.citation?.detail).toContain('thinking_level="minimal"');
    expect(flashLiteCell?.citation?.detail).toContain('0 thought tokens');

    // Target Server picker now includes gemini-3.5-flash-lite under Gemini 3.5
    const targetGemini35 = component.forecastTargetFamilyGroups
      .find(g => g.familyId === 'gemini')
      ?.sections.find(s => s.sectionId === 'gemini-3.5');
    expect(targetGemini35?.options.map(o => o.id)).toContain('gemini-3.5-flash-lite');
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
