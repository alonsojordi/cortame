import { legalPage } from "@/components/legal/legal-page";

/** Texto legal de Cortame (RF-61, ADR 0018). */
const page = legalPage("privacy");

export const generateMetadata = page.generateMetadata;
export default page.Page;
