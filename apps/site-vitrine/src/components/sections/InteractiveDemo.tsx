import { useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { useT } from "../../i18n/context";
import { Segmented } from "../ui/Segmented";
import { TreemapDemo } from "./TreemapDemo";
import { HistoryDemo } from "./HistoryDemo";

type Tab = "treemap" | "history";

export function InteractiveDemo() {
  const t = useT();
  const [tab, setTab] = useState<Tab>("treemap");
  return (
    <div className="demo__inner">
      <div className="demo__tabs">
        <Segmented
          kind="tabs"
          idPrefix="demo"
          ariaLabel={t.demo.title}
          value={tab}
          onChange={setTab}
          options={[
            { value: "treemap", label: t.demo.tabs.treemap },
            { value: "history", label: t.demo.tabs.history },
          ]}
        />
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <m.div
          key={tab}
          id={`demo-panel-${tab}`}
          role="tabpanel"
          aria-labelledby={`demo-tab-${tab}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
        >
          {tab === "treemap" ? <TreemapDemo /> : <HistoryDemo />}
        </m.div>
      </AnimatePresence>
    </div>
  );
}
