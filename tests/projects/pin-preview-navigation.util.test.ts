import { describe, expect, it } from "vitest";
import type { Job } from "../../src/features/jobs/types/job.types";
import {
  buildPinPreviewUrl,
  extractTrimmedPinsFromJob,
} from "../../src/features/projects/utils/pin-preview-navigation.util";

function createJob(jobCategory: string): Job {
  return {
    id: 29,
    job_category: jobCategory,
    project: 34,
    forms: [],
    levels: [
      {
        id: 38,
        name: "Level 1",
        plots: [
          {
            id: 3,
            name: "Plot 4",
            pins: [
              {
                id: 309,
                job_pin_id: 14,
                x_coordinate: 0,
                y_coordinate: 0,
                status: null,
                formId: 23,
                project_form: {
                  id: 23,
                  name: "AC Installation Form",
                  parent_form_id: 1,
                  submission_id: 35,
                  submission_status: "submitted",
                },
              },
            ],
          },
        ],
      },
    ],
  } as unknown as Job;
}

describe("project job pin template navigation", () => {
  it("adds the parent project form id to project job pin URLs", () => {
    const [pin] = extractTrimmedPinsFromJob(createJob("projectjob"));

    expect(pin.project_form_id).toBe(1);
    expect(new URL(buildPinPreviewUrl(pin), "http://localhost").searchParams.get("project_form_id")).toBe("1");
  });

  it("does not add the parent project form id to service job pin URLs", () => {
    const [pin] = extractTrimmedPinsFromJob(createJob("servicejob"));

    expect(pin.project_form_id).toBeUndefined();
    expect(new URL(buildPinPreviewUrl(pin), "http://localhost").searchParams.has("project_form_id")).toBe(false);
  });
});
