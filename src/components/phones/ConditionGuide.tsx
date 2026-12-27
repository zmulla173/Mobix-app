import { CONDITION_GUIDE_ITEMS } from '../../data/mockCatalog.ts';

/**
 * Plain-language smartphone condition guide with explicit TBD grading rubric disclaimer.
 */
export function ConditionGuide() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-[#456272] dark:text-[#A9C0CD]">
        General grade descriptions below help compare listings. Mobix&apos;s final physical
        inspection rubric is marked <span className="font-semibold text-[#C97D00] dark:text-[#F5B700]">[TBD]</span> until
        confirmed.
      </p>
      <div className="divide-y divide-[#0C1E28]/10 dark:divide-white/12 border border-[#0C1E28]/12 dark:border-white/14 rounded-xl overflow-hidden">
        {CONDITION_GUIDE_ITEMS.map((item) => (
          <div key={item.grade} className="p-4 bg-white/55 dark:bg-white/6 space-y-1">
            <p className="text-sm font-semibold text-[#0C1E28] dark:text-[#F4F8FB]">{item.grade}</p>
            <p className="text-sm text-[#264251] dark:text-[#D7E6EE]">{item.summary}</p>
            <p className="text-xs text-[#456272] dark:text-[#A9C0CD]">{item.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
