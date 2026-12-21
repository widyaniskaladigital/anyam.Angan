import type { StudioProject } from "../types/studio";
import { createEnterpriseProject } from "./enterpriseSeed";

export function createSeedProjects(): StudioProject[] {
  return [createEnterpriseProject()];
}
