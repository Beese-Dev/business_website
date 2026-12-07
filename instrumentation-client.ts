import { initBotId } from "botid/client/core";

// The consultation form's server action posts to the page it is rendered on.
// Keep this list in sync with every page that renders <ConsultationForm />.
initBotId({
  protect: [
    { path: "/", method: "POST" },
    { path: "/contact", method: "POST" },
  ],
});
