import { clearQueueCache } from "@/lib/mis";
import {
  deleteItem,
  deleteTopic,
  errorResponse,
  HttpError,
  listItems,
  listTopics,
  readSettingsBody,
  saveItem,
  saveTopic,
  sessionUser,
} from "@/lib/templates-db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await sessionUser();
    const [topics, items] = await Promise.all([listTopics(), listItems()]);
    return Response.json({ topics, items });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    await sessionUser(["ADMIN", "STAFF"]);
    const body = await readSettingsBody(request);
    switch (body.action) {
      case "saveItem":
        return Response.json({ id: await saveItem(body) });
      case "deleteItem":
        await deleteItem(body.id);
        return Response.json({ ok: true });
      case "saveTopic":
        return Response.json({ id: await saveTopic(body) });
      case "deleteTopic":
        await deleteTopic(body.id);
        clearQueueCache();
        return Response.json({ ok: true });
      default:
        throw new HttpError(400, "ไม่รู้จักคำสั่งนี้");
    }
  } catch (error) {
    return errorResponse(error);
  }
}
