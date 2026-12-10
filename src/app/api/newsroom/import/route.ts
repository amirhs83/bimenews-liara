import { createNewsroomHandler } from "@/lib/newsroom/protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const POST = createNewsroomHandler({
  token: () => process.env.NEWSROOM_PUBLISH_TOKEN,
  importDraft: async (payload) => {
    // Authentication and connection tests do not initialize/access the database.
    const { receiveNewsroomDraft } = await import("@/lib/newsroom/repository");
    return receiveNewsroomDraft(payload);
  },
});
