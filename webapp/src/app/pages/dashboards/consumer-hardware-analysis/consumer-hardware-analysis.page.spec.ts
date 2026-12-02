import {ComponentFixture, TestBed} from '@angular/core/testing';
import {CommonModule} from '@angular/common';
import {RouterLink, provideRouter} from '@angular/router';
import {of} from 'rxjs';

import {ConsumerHardwareAnalysisPage} from './consumer-hardware-analysis.page';
import {ConsumerHardwareTabEnum} from './enums/consumer-hardware-tab.enum';
import {ConsumerTypeEnum} from './enums/consumer-type.enum';
import {HardwareSegmentEnum} from './enums/hardware-segment.enum';
import {KvCacheQuantEnum} from './enums/kv-cache-quant.enum';
import {ModelClassEnum} from './enums/model-class.enum';
import {SourceColumnEnum} from './enums/source-column.enum';
import {WeightQuantEnum} from './enums/weight-quant.enum';
import {HardwareDatasetInterface} from './interfaces/hardware-dataset.interface';
import {HardwareDatasetService} from './services/hardware-dataset.service';
import {ALL_MODEL_CLASSES, MODEL_CLASS_BY_KEY} from './constants/model-classes.constant';
import {ModelClassFitInterface} from './interfaces/model-class-fit.interface';

function buildFixtureDataset(): HardwareDatasetInterface {
  const fits = ALL_MODEL_CLASSES.reduce((map, mc) => {
    map[mc.key] = {
      modelClass: mc.key,
      tokensPerGbps: 0.55 / mc.quantisedWeightsGb,
      gbPerToken: mc.quantisedWeightsGb / 0.55,
      bandwidthEfficiency: 0.55,
      rSquared: 0.99,
      sampleCount: 4,
      derived: mc.multiplier !== 1 || !mc.sourceColumn,
      sourceColumn: mc.sourceColumn,
    };
    return map;
  }, {} as Record<ModelClassEnum, ModelClassFitInterface>);

  const cell = (tps: number | null, wontFit = false) => ({tokensPerSecond: tps, wontFit, sourceRange: null});

  return {
    years: [2021, 2024, 2026],
    figureCountAtOneBillionPlus: 12,
    figureCountSubBillion: 2,
    foldedDevices: [],
    fits,
    devices: [
      {
        manufacturer: 'Apple',
        name: 'M4 Max',
        year: 2024,
        minMemoryGb: 36,
        maxMemoryGb: 128,
        memoryType: 'LPDDR5X',
        bandwidthGbps: 546,
        segment: HardwareSegmentEnum.AppleSoc,
        consumerType: ConsumerTypeEnum.ProLaptop,
        throughput: {
          [SourceColumnEnum.Tiny]: cell(130),
          [SourceColumnEnum.Nano]: cell(131),
          [SourceColumnEnum.Light]: cell(55),
          [SourceColumnEnum.Mid]: cell(36),
          [SourceColumnEnum.Large]: cell(18),
          [SourceColumnEnum.Xl]: cell(7.8),
        },
      },
      {
        manufacturer: 'Apple',
        name: 'M5 Max',
        year: 2026,
        minMemoryGb: 36,
        maxMemoryGb: 128,
        memoryType: 'LPDDR5X',
        bandwidthGbps: 614,
        segment: HardwareSegmentEnum.AppleSoc,
        consumerType: ConsumerTypeEnum.ProLaptop,
        throughput: {
          [SourceColumnEnum.Tiny]: cell(140),
          [SourceColumnEnum.Nano]: cell(150),
          [SourceColumnEnum.Light]: cell(70),
          [SourceColumnEnum.Mid]: cell(42),
          [SourceColumnEnum.Large]: cell(22),
          [SourceColumnEnum.Xl]: cell(10.5),
        },
      },
      {
        manufacturer: 'NVIDIA',
        name: 'RTX 5090',
        year: 2025,
        minMemoryGb: 32,
        maxMemoryGb: 32,
        memoryType: 'GDDR7',
        bandwidthGbps: 1792,
        segment: HardwareSegmentEnum.DiscreteGpu,
        consumerType: ConsumerTypeEnum.FlagshipGraphicsCard,
        throughput: {
          [SourceColumnEnum.Tiny]: cell(null),
          [SourceColumnEnum.Nano]: cell(null),
          [SourceColumnEnum.Light]: cell(null),
          [SourceColumnEnum.Mid]: cell(null),
          [SourceColumnEnum.Large]: cell(null),
          [SourceColumnEnum.Xl]: cell(null, true),
        },
      },
      {
        manufacturer: 'NVIDIA',
        name: 'RTX 5060',
        year: 2026,
        minMemoryGb: 8,
        maxMemoryGb: 8,
        memoryType: 'GDDR7',
        bandwidthGbps: 448,
        segment: HardwareSegmentEnum.DiscreteGpu,
        consumerType: ConsumerTypeEnum.MidRangeGraphicsCard,
        throughput: {
          [SourceColumnEnum.Tiny]: cell(null),
          [SourceColumnEnum.Nano]: cell(null),
          [SourceColumnEnum.Light]: cell(null),
          [SourceColumnEnum.Mid]: cell(null, true),
          [SourceColumnEnum.Large]: cell(null, true),
          [SourceColumnEnum.Xl]: cell(null, true),
        },
      },
    ],
  };
}

describe('ConsumerHardwareAnalysisPage', () => {
  let fixture: ComponentFixture<ConsumerHardwareAnalysisPage>;
  let component: ConsumerHardwareAnalysisPage;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ConsumerHardwareAnalysisPage],
      imports: [CommonModule, RouterLink],
      providers: [
        provideRouter([]),
        {
          provide: HardwareDatasetService,
          useValue: {load: () => of(buildFixtureDataset())},
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ConsumerHardwareAnalysisPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders inline speeds on Hero cells and jumps to Matrix on category click', () => {
    const proRow = component.heroRows.find(r => r.type === ConsumerTypeEnum.ProLaptop)!;
    expect(proRow.present).toBeTrue();
    const lightIdx = component.modelClasses.findIndex(c => c.key === ModelClassEnum.Light);
    expect(proRow.cells[lightIdx].valueLabel).not.toBe('');
    expect(proRow.cells[lightIdx].shortDisplay).not.toBe('');

    component.jumpToCategoryInMatrix(ConsumerTypeEnum.ProLaptop);
    expect(component.activeTab).toBe(ConsumerHardwareTabEnum.Matrix);
    expect(component.matrixFilter).toBe(ConsumerTypeEnum.ProLaptop);
  });

  it('supports pickable Goal band and Hero-linked year clicks on Horizon', () => {
    expect(component.horizonChart).toBeDefined();
    expect(component.horizonChart!.goalThresholdY).not.toBeNull();
    expect(component.horizonChart!.heroYear).toBe(2026);

    component.onHorizonYearClick(2024);
    expect(component.year).toBe(2024);
    expect(component.horizonChart!.heroYear).toBe(2024);

    component.onGoalBandChange({target: {value: '4'}} as unknown as Event);
    expect(component.goalBandIndex).toBe(4);
    expect(component.horizonChart!.goalLabel).toContain('Instant');
  });

  it('builds a machine verdict and custom spec simulation in Check your machine', () => {
    expect(component.machineFinderOpen).toBeFalse();
    component.toggleMachineFinder();
    expect(component.machineFinderOpen).toBeTrue();
    expect(component.machineVerdict).toBeDefined();
    expect(component.machineVerdict!.cells.length).toBe(component.modelClasses.length);

    component.customRamGb = 64;
    component.customBandwidthGbps = 800;
    component.customSegment = HardwareSegmentEnum.AppleSoc;
    component.applyCustomMachine();
    expect(component.machineVerdict!.isCustom).toBeTrue();
    expect(component.machineVerdict!.specsSummary).toContain('64 GB');
    expect(component.machineVerdict!.specsSummary).toContain('800 GB/s');
  });

  it('filters Matrix by minimum RAM, sorts by model column, and builds side-by-side comparison', () => {
    component.onMatrixMinMemory(32);
    expect(component.matrixShownCount).toBe(3);

    component.onMatrixSortColumn(ModelClassEnum.Light);
    expect(component.isMatrixRanked).toBeTrue();
    expect(component.matrixGroups[0].rows[0].deviceName).toBe('RTX 5090');

    component.toggleCompareMachine('RTX 5090');
    component.toggleCompareMachine('M5 Max');
    expect(component.comparisonColumns.length).toBe(2);
    expect(component.comparisonColumns[0].frontierWontFit).toBeTrue();
    expect(component.comparisonColumns[1].frontierWontFit).toBeFalse();
  });

  it('updates columns and speeds live when toggling Software Levers (Weights, KV Q8, +MoE)', () => {
    const baseCols = component.modelClasses.length;
    component.onToggleMoe(true);
    expect(component.modelClasses.length).toBe(baseCols + 1);
    expect(component.modelClasses.some(c => c.key === ModelClassEnum.Moe30B)).toBeTrue();

    // RTX 5060 (8 GB) cannot fit MoE 30B (20 GB needed at Q4), while M5 Max (128 GB) runs it fast.
    component.onMatrixMinMemory(0);
    const allRows = component.matrixGroups.flatMap(g => g.rows);
    const moeIdx = component.modelClasses.findIndex(c => c.key === ModelClassEnum.Moe30B);
    const rtx5060 = allRows.find(r => r.deviceName === 'RTX 5060')!;
    const m5Max = allRows.find(r => r.deviceName === 'M5 Max')!;
    expect(rtx5060.cells[moeIdx].display).toBe('won’t fit');
    expect(m5Max.cells[moeIdx].tokensPerSecond).toBeGreaterThan(50);

    const q4Speed = m5Max.cells[moeIdx].tokensPerSecond!;
    component.onWeightQuant(WeightQuantEnum.Q8);
    component.onKvCacheQuant(KvCacheQuantEnum.Q8);
    const updatedM5Max = component.matrixGroups.flatMap(g => g.rows).find(r => r.deviceName === 'M5 Max')!;
    expect(updatedM5Max.cells[moeIdx].tokensPerSecond!).toBeLessThan(q4Speed);
    expect(MODEL_CLASS_BY_KEY[ModelClassEnum.Moe30B].totalWeightsGb).toBe(18);
  });
});
