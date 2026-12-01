import { requireOrg } from "@/lib/session";
import { ImportForms } from "./forms";

export default async function ImportarPage() {
  await requireOrg();
  return (
    <div className="space-y-4">
      <h1 className="page-title">Importar</h1>
      <ImportForms />
    </div>
  );
}
