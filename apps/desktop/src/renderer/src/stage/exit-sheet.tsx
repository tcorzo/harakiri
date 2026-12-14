import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { quitLine, updateStatusQuery } from "../settings/quit-line";
import { focusFirst } from "../ui/focus";
import { SheetChoice, SheetLine, StageSheet } from "../ui/sheet";

/** Asks before Back on Home's top line leaves the app; Stay is focused, so a stray press stays. */
export const ExitSheet = ({ onStay }: { readonly onStay: () => void }) => {
  const { data: updates } = useQuery(updateStatusQuery);

  useEffect(() => {
    focusFirst("exit-stay");
  }, []);

  return (
    <StageSheet title="Leave harakiri?" focusKey="exit-sheet" onClose={onStay} dim>
      <SheetLine focusKey="exit-stay" label="Stay" current={false} then={onStay}>
        <SheetChoice name="Stay" />
      </SheetLine>
      <SheetLine
        focusKey="exit-quit"
        label="Quit harakiri"
        current={false}
        closes={false}
        then={() => {
          void window.harakiri.app.quit();
        }}
      >
        <SheetChoice name="Quit harakiri" detail={quitLine(updates)} />
      </SheetLine>
    </StageSheet>
  );
};
