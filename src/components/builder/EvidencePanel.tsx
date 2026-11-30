import React, { useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, CircleDot, ExternalLink, ShieldCheck, Wrench } from 'lucide-react';
import {
  EVIDENCE,
  EVIDENCE_LEVEL_COLORS,
  EVIDENCE_LEVEL_LABELS,
  evidenceLevel,
  getEvidenceSource,
  getPlantEvidence,
  STATUS_COLORS,
} from '../../lib/evidence';
import { EVIDENCE_STATUS_LABELS, type EvidenceStatus } from '../../types/evidence';
import { useAppStore } from '../../store/useAppStore';
import { formatObserved, getPlantObservations } from '../../lib/observations';
import { OBSERVATION_METHOD_LABELS } from '../../types/observation';
import type { PlantCorrection, PlantCorrectionStatus } from '../../types/plant';

const CORRECTION_STYLE: Record<PlantCorrectionStatus, { label: string; text: string }> = {
  toegepast: { label: 'Gecorrigeerd', text: 'text-sky-300' },
  aangevuld: { label: 'Aangevuld', text: 'text-emerald-300' },
  verworpen: { label: 'Bron verworpen', text: 'text-rose-300' },
  open: { label: 'Open', text: 'text-amber-300' },
};

const STATUS_ICON: Record<EvidenceStatus, React.ReactNode> = {
  bevestigd: <CheckCircle2 className="h-3 w-3" />,
  plausibel: <CircleDot className="h-3 w-3" />,
  afwijkend: <AlertTriangle className="h-3 w-3" />,
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' });

export const EvidencePanel: React.FC<{ plantId: string }> = ({ plantId }) => {
  const [showAll, setShowAll] = useState(false);
  const ev = getPlantEvidence(plantId);
  const plant = useAppStore((s) => s.plants.find((p) => p.id === plantId));
  const corrections: PlantCorrection[] = plant?.corrections ?? [];
  const observations = getPlantObservations(plantId);
  const level = evidenceLevel(ev);

  if (!ev) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-[11px] text-slate-400">
        Voor deze centrale is nog geen bewijs verzameld. Draai{' '}
        <code className="text-slate-300">python scripts/collect_evidence.py</code>.
      </div>
    );
  }

  const { summary } = ev;
  const pct = (n: number) => (summary.total ? (n / summary.total) * 100 : 0);
  // Afwijkingen eerst, zodat problemen direct zichtbaar zijn
  const order: Record<EvidenceStatus, number> = { afwijkend: 0, plausibel: 1, bevestigd: 2 };
  const sorted = [...ev.checks].sort((a, b) => order[a.status] - order[b.status]);
  const visible = showAll ? sorted : sorted.slice(0, 6);
  const listSource = ev.wikiListMatch ? getEvidenceSource(ev.wikiListMatch.sourceId) : undefined;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-slate-200 text-xs">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Bewijs uit echte data
        </div>
        <span
          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
          style={{
            color: EVIDENCE_LEVEL_COLORS[level],
            backgroundColor: `${EVIDENCE_LEVEL_COLORS[level]}1f`,
            border: `1px solid ${EVIDENCE_LEVEL_COLORS[level]}55`,
          }}
        >
          {EVIDENCE_LEVEL_LABELS[level]}
        </span>
      </div>

      {summary.total > 0 && (
        <div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div className="bg-emerald-400" style={{ width: `${pct(summary.confirmed)}%` }} />
            <div className="bg-amber-400" style={{ width: `${pct(summary.plausible)}%` }} />
            <div className="bg-rose-400" style={{ width: `${pct(summary.deviating)}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-400">
            <span>
              <strong className="text-emerald-300">{summary.confirmed}</strong> bevestigd ·{' '}
              <strong className="text-amber-300">{summary.plausible}</strong> plausibel ·{' '}
              <strong className="text-rose-300">{summary.deviating}</strong> afwijkend
            </span>
            <span>{summary.total} checks</span>
          </div>
        </div>
      )}

      {ev.wikiListMatch && listSource ? (
        <div className="text-[10px] text-slate-400 leading-relaxed">
          Gekoppeld aan rij <strong className="text-slate-200">“{ev.wikiListMatch.rowName}”</strong>
          {ev.wikiListMatch.table === 'decommissioned' && (
            <span className="text-rose-300"> (tabel stilgelegde installaties)</span>
          )}{' '}
          in{' '}
          <a
            href={listSource.permalink || listSource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-300 hover:text-amber-300 underline decoration-dotted"
          >
            {listSource.label}
          </a>
          {listSource.revisionId ? ` (revisie ${listSource.revisionId})` : ''}.
        </div>
      ) : (
        <div className="rounded-lg border border-slate-700 bg-slate-950/60 p-2 text-[10px] text-slate-400 leading-relaxed">
          Deze centrale staat <strong className="text-slate-200">niet</strong> in de Wikipedia-lijsten van
          Duitse MVA’s en EBS-centrales. Lijnen, doorzet en vermogen zijn daarom niet onafhankelijk bevestigd.
        </div>
      )}

      <div className="space-y-1.5">
        {visible.map((c, idx) => {
          const col = STATUS_COLORS[c.status];
          const src = getEvidenceSource(c.sourceId);
          return (
            <div key={`${c.field}-${idx}`} className={`rounded-lg border ${col.border} ${col.bg} p-2`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-100">{c.label}</span>
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold ${c.correctedFrom ? 'text-sky-300' : col.text}`}>
                  {c.correctedFrom ? <Wrench className="h-3 w-3" /> : STATUS_ICON[c.status]}
                  {c.correctedFrom ? 'Gecorrigeerd uit bron' : EVIDENCE_STATUS_LABELS[c.status]}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2 text-[10px]">
                <div className="min-w-0">
                  <span className="block text-slate-500">Dataset</span>
                  <span className="block truncate text-slate-300" title={c.claimed}>{c.claimed}</span>
                  {c.correctedFrom && (
                    <span className="block truncate text-slate-500 line-through" title={`Oorspronkelijke claim: ${c.correctedFrom}`}>
                      {c.correctedFrom}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <span className="block text-slate-500">Bron</span>
                  <span className={`block truncate font-medium ${col.text}`} title={c.observed}>{c.observed}</span>
                </div>
              </div>
              {c.detail && <div className="mt-1 text-[10px] leading-snug text-slate-500">{c.detail}</div>}
              <a
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[10px] text-sky-400 hover:text-amber-300"
              >
                {src?.label ?? c.sourceId}
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
          );
        })}
        {sorted.length > 6 && (
          <button
            onClick={() => setShowAll((v) => !v)}
            className="w-full rounded-lg border border-slate-800 py-1 text-[10px] font-medium text-slate-400 hover:text-white"
          >
            {showAll ? 'Minder tonen' : `Alle ${sorted.length} checks tonen`}
          </button>
        )}
      </div>

      {corrections.length > 0 && (
        <div className="pt-2 border-t border-slate-800 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Correcties uit bronnen ({corrections.filter((c) => c.status === 'toegepast').length} toegepast)
          </div>
          {corrections.map((c, idx) => {
            const st = CORRECTION_STYLE[c.status];
            return (
              <div key={`corr-${idx}`} className="rounded-md border border-slate-800 bg-slate-950/50 p-1.5 text-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-200">{c.field}</span>
                  <span className={`font-bold ${st.text}`}>{st.label}</span>
                </div>
                <div className="text-slate-400">
                  <span className={c.status === 'toegepast' ? 'line-through text-slate-500' : ''}>{c.fromDisplay}</span>
                  {' → '}
                  <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-slate-200 hover:text-amber-300">
                    {c.toDisplay}
                  </a>
                </div>
                <div className="leading-snug text-slate-500">{c.reason}</div>
              </div>
            );
          })}
        </div>
      )}

      {observations.length > 0 && (
        <div className="pt-2 border-t border-slate-800 space-y-1.5">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <Camera className="h-3 w-3" /> Veldwaarnemingen
          </div>
          {observations.map((o) => (
            <div key={o.id} className="rounded-md border border-slate-800 bg-slate-950/50 p-1.5 text-[10px] text-slate-400">
              <div className="flex justify-between gap-2 text-slate-300">
                <span className="font-semibold">
                  {OBSERVATION_METHOD_LABELS[o.method]}
                  {o.confidence && o.confidence !== 'hoog' && (
                    <span className="ml-1 font-normal text-amber-300">(zekerheid: {o.confidence})</span>
                  )}
                </span>
                <span>{o.date}</span>
              </div>
              <div className="text-slate-500">{o.source}</div>
              <ul className="mt-1 list-disc space-y-0.5 pl-3.5">
                {o.findings.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
              {o.location && (
                <div className="mt-1 text-slate-300">
                  Ligging: {o.location.lat.toFixed(4)}, {o.location.lon.toFixed(4)} (± {o.location.toleranceM} m)
                </div>
              )}
              {o.cooling?.acc && (
                <div className="mt-1 text-slate-300">
                  ACC:{' '}
                  {[
                    o.cooling.acc.streets !== undefined && `${formatObserved(o.cooling.acc.streets)} straat`,
                    o.cooling.acc.cells !== undefined && `${formatObserved(o.cooling.acc.cells)} cellen`,
                    o.cooling.acc.tableHeightM !== undefined && `tafel ${formatObserved(o.cooling.acc.tableHeightM, 'm')}`,
                    o.cooling.acc.windwallsToApex && 'windwanden tot de nok',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {ev.facts.length > 0 && (
        <div className="pt-2 border-t border-slate-800 space-y-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Aanvullende feiten uit bronnen
          </div>
          {ev.facts.map((f, idx) => (
            <div key={`fact-${idx}`} className="flex items-start justify-between gap-2 text-[10px]">
              <span className="text-slate-400 shrink-0">{f.label}</span>
              <a
                href={f.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-right text-slate-200 hover:text-amber-300"
              >
                {f.value}
              </a>
            </div>
          ))}
        </div>
      )}

      <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
        {ev.verifiedWikipedia && (
          <EvidenceLink href={ev.verifiedWikipedia.url} label={`Wikipedia: ${ev.verifiedWikipedia.title}`} />
        )}
        {ev.osm && (
          <EvidenceLink href={ev.osm.url} label={`OSM ${ev.osm.osmType}/${ev.osm.osmId}`} />
        )}
        {ev.wikidata && <EvidenceLink href={ev.wikidata.url} label={`Wikidata ${ev.wikidata.id}`} />}
      </div>

      <div className="text-[9px] text-slate-600">
        Opgehaald {formatDate(EVIDENCE.generatedAt)} door {EVIDENCE.generator}
      </div>
    </div>
  );
};

const EvidenceLink: React.FC<{ href: string; label: string }> = ({ href, label }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex max-w-full items-center gap-1 truncate rounded-md border border-slate-700 bg-slate-950/60 px-1.5 py-0.5 text-[10px] text-sky-300 hover:border-amber-500/50 hover:text-amber-300"
  >
    <span className="truncate">{label}</span>
    <ExternalLink className="h-2.5 w-2.5 shrink-0" />
  </a>
);
