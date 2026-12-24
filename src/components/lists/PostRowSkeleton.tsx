/** 순위가 있는 그림 행을 불러오는 동안의 자리. PostRow 와 같은 칸으로 나눈다. */
export function PostRowSkeleton() {
  return (
    <div
      aria-hidden
      className="grid grid-cols-[44px_minmax(0,1fr)_184px] items-start border-t border-line py-7 phone:grid-cols-[34px_minmax(0,1fr)_104px] phone:py-[22px]"
    >
      <div className="mt-2 size-4 bg-soft" />
      <div className="mr-9 space-y-3 phone:mr-[18px]">
        <div className="h-7 w-3/4 bg-soft" />
        <div className="h-5 w-full bg-soft phone:hidden" />
        <div className="h-4 w-40 max-w-full bg-soft" />
      </div>
      <div className="h-[124px] bg-soft phone:h-[88px]" />
    </div>
  );
}
