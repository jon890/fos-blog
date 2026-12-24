import { DISPLAY_TIME_ZONE } from "@/lib/date-utils";
import type { Material } from "@/lib/study/contracts";
import { MaterialStateEditor, type DesiredMaterialState, type MaterialStateSaveResult } from "./MaterialStateEditor";

type Props = {
  material: Material;
  onSaveState: (materialId: number, input: DesiredMaterialState) => Promise<MaterialStateSaveResult>;
};

function formatPublishedAt(value: string | null): string {
  if (!value) return "발행일 정보 없음";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "발행일 정보 없음";
  return new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: DISPLAY_TIME_ZONE }).format(date);
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export function MaterialCard({ material, onSaveState }: Props) {
  const hasSafeLink = isHttpsUrl(material.canonicalUrl);
  return (
    <article className="border border-line bg-soft p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="text-lg font-semibold leading-snug break-keep">{material.title}</h3>
          <p className="text-sm text-mut">{formatPublishedAt(material.publishedAt)} · {material.kind}</p>
        </div>
        {hasSafeLink && <a href={material.canonicalUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 border border-line px-3 py-1.5 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">원문 열기<span className="sr-only">: {material.title}</span></a>}
      </div>
      {material.sources.length > 0 && <p className="mt-3 text-sm text-mut">소스: {material.sources.map((source) => source.sourceName).join(", ")}</p>}
      {material.excerpt && <p className="mt-3 whitespace-pre-wrap text-sm text-mut">{material.excerpt}</p>}
      {material.tags.length > 0 && <ul aria-label="태그" className="mt-3 flex flex-wrap gap-2">{material.tags.map((tag) => <li key={tag} className="border border-line px-2 py-0.5 text-xs">{tag}</li>)}</ul>}
      <p className="mt-3 text-sm">{material.previouslyRecommended ? "이전에 추천된 자료" : "아직 추천되지 않은 자료"}</p>
      <MaterialStateEditor state={material.state} onSave={(input) => onSaveState(material.id, input)} />
    </article>
  );
}
