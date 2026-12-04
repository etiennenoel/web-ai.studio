import {Inject, Injectable, PLATFORM_ID} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {isPlatformBrowser} from '@angular/common';
import {EMPTY, Observable, map, shareReplay} from 'rxjs';

import {
  BenchmarkKey,
  BenchmarkModel,
  InstructionFollowingDataset,
  LineageDefinition,
  MatrixPreset,
  MatrixRowKey,
  ServerTargetOption,
} from '../interfaces/instruction-following.interface';

const DATASET_VERSION = '1.15.1';
const DATASET_URL = `/data/instruction-following-benchmarks.json?v=${DATASET_VERSION}`;
const ALLOWED_MATRIX_ROWS: ReadonlySet<MatrixRowKey> = new Set([
  'ifbench',
  'ifbenchFast',
  'ifeval',
  'multichallenge',
]);

@Injectable({
  providedIn: 'root',
})
export class InstructionFollowingDatasetService {
  private dataset$?: Observable<InstructionFollowingDataset>;

  constructor(
    private readonly http: HttpClient,
    @Inject(PLATFORM_ID) private readonly platformId: object
  ) {}

  load(): Observable<InstructionFollowingDataset> {
    if (!isPlatformBrowser(this.platformId)) {
      return EMPTY;
    }

    this.dataset$ ??= this.http.get<unknown>(DATASET_URL).pipe(
      map(raw => this.validateDataset(raw)),
      shareReplay({bufferSize: 1, refCount: false})
    );

    return this.dataset$;
  }

  private validateDataset(raw: unknown): InstructionFollowingDataset {
    if (!raw || typeof raw !== 'object') {
      throw new Error('Invalid instruction-following dataset payload.');
    }
    const obj = raw as Record<string, unknown>;

    const models = this.validateModels(obj['models']);
    const modelIds = new Set(models.map(m => m.id));
    const lineages = this.validateLineages(obj['lineages']);
    const rawBenchLineages = (obj['benchmarkLineages'] ?? {}) as Record<string, unknown>;
    const benchmarkLineages = {
      ifbenchFast: this.validateLineages(rawBenchLineages['ifbenchFast']),
      ifeval: this.validateLineages(rawBenchLineages['ifeval']),
      multichallenge: this.validateLineages(rawBenchLineages['multichallenge']),
    };
    const lineageIds = new Set(lineages.map(l => l.id));
    const presets = this.validatePresets(obj['presets'], modelIds);
    const defaultTrackedLineages = Array.isArray(obj['defaultTrackedLineages'])
      ? obj['defaultTrackedLineages']
          .filter((id): id is string => typeof id === 'string' && lineageIds.has(id))
      : lineages.slice(0, 3).map(l => l.id);

    const rawTargets = (obj['serverTargets'] ?? {}) as Record<string, unknown>;
    const serverTargets: InstructionFollowingDataset['serverTargets'] = {
      ifbench: this.validateTargets(rawTargets['ifbench']),
      ifbenchFast: this.validateTargets(rawTargets['ifbenchFast']),
      ifeval: this.validateTargets(rawTargets['ifeval']),
      multichallenge: this.validateTargets(rawTargets['multichallenge']),
    };

    const meta = (obj['metadata'] ?? {}) as Record<string, unknown>;

    return {
      metadata: {
        updatedAt: typeof meta['updatedAt'] === 'string' ? meta['updatedAt'] : '',
        version: typeof meta['version'] === 'string' ? meta['version'] : '1.0.0',
        notes: typeof meta['notes'] === 'string' ? meta['notes'] : '',
      },
      presets,
      models,
      lineages,
      benchmarkLineages,
      defaultTrackedLineages: defaultTrackedLineages.length
        ? defaultTrackedLineages
        : lineages.slice(0, 3).map(l => l.id),
      serverTargets,
    };
  }

  private validateModels(raw: unknown): BenchmarkModel[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const out: BenchmarkModel[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const m = item as Record<string, unknown>;
      const id = this.safeId(m['id']);
      const name = this.safeString(m['name'], 80);
      if (!id || !name) {
        continue;
      }
      const scoresObj = (m['scores'] ?? {}) as Record<string, unknown>;
      const estObj = (m['estimatedScores'] ?? {}) as Record<string, unknown>;
      const srcObj = (m['sources'] ?? {}) as Record<string, unknown>;

      const deployment = m['deployment'] === 'server' ? 'server' : 'local';
      const estIfbench = this.safeScore(estObj['ifbench']);

      out.push({
        id,
        name,
        provider: this.safeString(m['provider'], 40),
        family: this.safeString(m['family'], 32),
        deployment,
        paramsShort: this.safeString(m['paramsShort'], 32),
        paramsDetail: this.safeString(m['paramsDetail'], 48),
        releasedLabel: this.safeString(m['releasedLabel'], 24),
        releasedYear: typeof m['releasedYear'] === 'number' && Number.isFinite(m['releasedYear'])
          ? m['releasedYear']
          : 2026,
        scores: {
          ifeval: this.safeScore(scoresObj['ifeval']),
          ifbench: this.safeScore(scoresObj['ifbench']),
          ifbenchFast: this.safeScore(scoresObj['ifbenchFast']),
          multichallenge: this.safeScore(scoresObj['multichallenge']),
        },
        estimatedScores: estIfbench !== null ? {ifbench: estIfbench} : undefined,
        sources: {
          ifeval: this.safeString(srcObj['ifeval'], 32) || undefined,
          ifbench: this.safeString(srcObj['ifbench'], 32) || undefined,
          ifbenchFast: this.safeString(srcObj['ifbenchFast'], 32) || undefined,
          multichallenge: this.safeString(srcObj['multichallenge'], 32) || undefined,
        },
      });
    }
    return out;
  }

  private validateLineages(raw: unknown): LineageDefinition[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const out: LineageDefinition[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const l = item as Record<string, unknown>;
      const id = this.safeId(l['id']);
      const title = this.safeString(l['title'], 80);
      if (!id || !title || !Array.isArray(l['points'])) {
        continue;
      }
      const points = l['points']
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map(p => ({
          year: typeof p['year'] === 'number' && Number.isFinite(p['year']) ? p['year'] : NaN,
          score: this.safeScore(p['score']),
          label: this.safeString(p['label'], 60),
          date: this.safeString(p['date'], 24),
        }))
        .filter(
          (p): p is {year: number; score: number; label: string; date: string} =>
            Number.isFinite(p.year) && p.score !== null && p.label.length > 0
        )
        .sort((a, b) => a.year - b.year);

      if (points.length >= 2) {
        out.push({
          id,
          title,
          subtitle: this.safeString(l['subtitle'], 100),
          shortMeta: this.safeString(l['shortMeta'], 48),
          dumbbellSub: this.safeString(l['dumbbellSub'], 80),
          points,
        });
      }
    }
    return out;
  }

  private validatePresets(raw: unknown, allowedModelIds: ReadonlySet<string>): MatrixPreset[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const out: MatrixPreset[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const p = item as Record<string, unknown>;
      const id = this.safeId(p['id']);
      const label = this.safeString(p['label'], 32);
      if (!id || !label || !Array.isArray(p['cols'])) {
        continue;
      }
      const cols = p['cols'].filter(
        (c): c is string => typeof c === 'string' && allowedModelIds.has(c)
      );
      const colSet = new Set(cols);
      const rawPlottedCols = Array.isArray(p['plottedCols'])
        ? p['plottedCols'].filter((c): c is string => typeof c === 'string' && colSet.has(c))
        : [];
      const plottedCols =
        rawPlottedCols.length > 0 ? cols.filter(c => rawPlottedCols.includes(c)) : undefined;
      const rawRows = Array.isArray(p['rows'])
        ? p['rows'].filter(
            (r): r is MatrixRowKey => typeof r === 'string' && ALLOWED_MATRIX_ROWS.has(r as MatrixRowKey)
          )
        : [];
      const rows: MatrixRowKey[] = rawRows.length > 0 ? rawRows : ['ifbench'];
      const group =
        p['group'] === 'family' || (!p['group'] && (id === 'gemma-4' || id === 'gemma-3-vs-4'))
          ? 'family'
          : 'comparison';
      if (cols.length > 0) {
        out.push({id, label, group, cols, ...(plottedCols ? {plottedCols} : {}), rows});
      }
    }
    return out;
  }

  private validateTargets(raw: unknown): ServerTargetOption[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const out: ServerTargetOption[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const t = item as Record<string, unknown>;
      const id = this.safeId(t['id']);
      const name = this.safeString(t['name'], 60);
      const score = this.safeScore(t['score']);
      if (id && name && score !== null) {
        out.push({id, name, score, estimated: t['estimated'] === true});
      }
    }
    return out;
  }

  private safeId(value: unknown): string {
    if (typeof value !== 'string') {
      return '';
    }
    const trimmed = value.trim();
    return /^[a-z0-9._-]{1,64}$/i.test(trimmed) ? trimmed : '';
  }

  private safeString(value: unknown, maxLen: number): string {
    if (typeof value !== 'string') {
      return '';
    }
    return value.trim().slice(0, maxLen);
  }

  private safeScore(value: unknown): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return null;
    }
    if (value < 0 || value > 100) {
      return null;
    }
    return value;
  }
}
