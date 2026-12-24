import { FieldSection } from "@/components/ui/field-section";
import { Wrap } from "@/components/ui/wrap";

const LINE_WIDTHS = ["w-full", "w-5/6", "w-full", "w-3/4", "w-full", "w-2/3"];

/** 글을 불러오는 동안의 자리. 머리의 높이를 실제 글과 맞춰 본문이 밀리지 않게 한다. */
export default function PostLoading() {
  return (
    <div role="status" aria-label="글을 불러오는 중">
      <FieldSection className="h-[480px] tablet:h-[520px]" />
      <Wrap className="pt-16">
        <div className="max-w-[720px] space-y-5 narrow:mx-auto">
          {LINE_WIDTHS.map((width, index) => (
            <div key={index} className={`h-5 bg-soft ${width}`} />
          ))}
        </div>
      </Wrap>
    </div>
  );
}
