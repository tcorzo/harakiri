import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { quitLine, updateStatusQuery } from "../settings/quit-line";
import { focusFirst } from "../ui/focus";
import { Sheet, SheetAction } from "../ui/sheet";

/** Asks before Back on Home's top line leaves the app; Stay is focused, so a stray press stays. */
export const ExitSheet = ({ onStay }: { readonly onStay: () => void }) => {
  const { data: updates } = useQuery(updateStatusQuery);

  useEffect(() => {
    focusFirst("exit-stay");
  }, []);

  return (
    <Sheet title="Leave harakiri?" focusKey="exit-sheet" onClose={onStay}>
      <SheetAction focusKey="exit-stay" label="Stay" then={onStay} />
      <SheetAction
        focusKey="exit-quit"
        label="Quit harakiri"
        detail={quitLine(updates)}
        closes={false}
        then={() => {
          void window.harakiri.app.quit();
        }}
      />
    </Sheet>
  );
};
