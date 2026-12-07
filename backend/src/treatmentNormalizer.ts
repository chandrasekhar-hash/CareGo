export type TreatmentEntryKind = "procedure" | "condition" | "ambiguous";

export interface NormalizedTreatment {
  rawQuery: string;
  canonicalName: string;
  condition: string;
  specialty: string;
  departmentId?: string;
  departmentName?: string;
  treatmentId?: string;
  isCustomQuery?: boolean;
  entryKind: TreatmentEntryKind;
  searchSynonyms: string[];
  clarificationNeeded: boolean;
  clarificationNote: string | null;
  clarificationOptions: string[];
  multiPathwayCondition: boolean;
  suggestedPathways: string[];
}

interface HintRule {
  patterns: RegExp[];
  canonicalName: string;
  condition: string;
  specialty: string;
  entryKind: TreatmentEntryKind;
  searchSynonyms: string[];
  clarificationNote?: string;
  clarificationOptions?: string[];
  multiPathwayCondition?: boolean;
  suggestedPathways?: string[];
}

const TREATMENT_HINTS: HintRule[] = [
  {
    patterns: [/^knee problem$/i, /^knee pain$/i, /^bad knee$/i],
    canonicalName: "Knee Condition (Clarification Needed)",
    condition: "Knee pathology (unspecified)",
    specialty: "Orthopaedics",
    entryKind: "ambiguous",
    searchSynonyms: ["Total Knee Replacement", "Knee Arthroscopy"],
    clarificationNote:
      "Please specify whether you are seeking pricing for Total Knee Replacement, Partial Knee Replacement, Knee Arthroscopy, or ACL Reconstruction.",
    clarificationOptions: [
      "Total Knee Replacement",
      "Partial Knee Replacement",
      "Knee Arthroscopy",
      "ACL Reconstruction",
    ],
  },
  {
    patterns: [/^bone replacement$/i, /^joint replacement$/i],
    canonicalName: "Joint Replacement (Clarification Needed)",
    condition: "Degenerative joint disease (unspecified)",
    specialty: "Orthopaedics",
    entryKind: "ambiguous",
    searchSynonyms: ["Total Knee Replacement", "Total Hip Replacement"],
    clarificationNote:
      "Please clarify which joint procedure you are researching, such as Total Knee Replacement, Total Hip Replacement, or Shoulder Replacement.",
    clarificationOptions: [
      "Total Knee Replacement",
      "Total Hip Replacement",
      "Shoulder Joint Replacement",
    ],
  },
  {
    patterns: [/^heart problem$/i, /^heart issue$/i, /^cardiac problem$/i],
    canonicalName: "Cardiac Condition (Clarification Needed)",
    condition: "Cardiovascular condition (unspecified)",
    specialty: "Cardiology and Cardiac Surgery",
    entryKind: "ambiguous",
    searchSynonyms: ["Coronary Artery Bypass Grafting (CABG)", "Angioplasty (PCI)"],
    clarificationNote:
      "Please specify the cardiac procedure or diagnosis you want researched (for example: Angioplasty / PCI, Coronary Artery Bypass Grafting (CABG), or Heart Valve Replacement).",
    clarificationOptions: [
      "Coronary Artery Bypass Grafting (CABG)",
      "Angioplasty (PCI)",
      "Heart Valve Replacement",
    ],
  },
  {
    patterns: [/\b(heart bypass|cabg|coronary bypass|coronary artery bypass)\b/i],
    canonicalName: "Coronary Artery Bypass Grafting (CABG)",
    condition: "Coronary Artery Disease",
    specialty: "Cardiology and Cardiac Surgery",
    entryKind: "procedure",
    searchSynonyms: ["CABG", "coronary artery bypass surgery", "open heart bypass surgery"],
  },
  {
    patterns: [/\b(angioplasty|pci|coronary stent|stent placement)\b/i],
    canonicalName: "Angioplasty (PCI)",
    condition: "Coronary Artery Disease",
    specialty: "Cardiology and Cardiac Surgery",
    entryKind: "procedure",
    searchSynonyms: ["percutaneous coronary intervention", "coronary angioplasty stenting"],
  },
  {
    patterns: [/\b(tkr|total knee replacement|knee replacement|knee arthroplasty)\b/i],
    canonicalName: "Total Knee Replacement",
    condition: "Knee Osteoarthritis",
    specialty: "Orthopaedics and Joint Replacement",
    entryKind: "procedure",
    searchSynonyms: ["total knee arthroplasty", "unilateral knee replacement", "TKR"],
  },
  {
    patterns: [/\b(thr|total hip replacement|hip replacement|hip arthroplasty)\b/i],
    canonicalName: "Total Hip Replacement",
    condition: "Hip Joint Disorders",
    specialty: "Orthopaedics and Joint Replacement",
    entryKind: "procedure",
    searchSynonyms: ["total hip arthroplasty", "unilateral hip replacement", "THR"],
  },
  {
    patterns: [/\b(ivf baby treatment|ivf|in vitro fertilisation|in vitro fertilization|test tube baby)\b/i],
    canonicalName: "In Vitro Fertilisation (IVF)",
    condition: "Infertility Evaluation",
    specialty: "Fertility and IVF",
    entryKind: "procedure",
    searchSynonyms: ["IVF cycle cost", "assisted reproductive technology IVF", "ICSI IVF"],
  },
  {
    patterns: [/\b(breast cancer operation|breast cancer surgery|mastectomy|lumpectomy)\b/i],
    canonicalName: "Breast Cancer Surgery",
    condition: "Breast Cancer",
    specialty: "Oncology and Cancer Care",
    entryKind: "procedure",
    searchSynonyms: ["mastectomy cost", "lumpectomy breast conserving surgery cost", "breast oncology surgery"],
  },
  {
    patterns: [/\b(dental implant|dental implants|tooth implant)\b/i],
    canonicalName: "Dental Implants",
    condition: "Missing Teeth / Edentulism",
    specialty: "Dental Care",
    entryKind: "procedure",
    searchSynonyms: ["single dental implant crown", "titanium dental implant cost"],
  },
  {
    patterns: [/\b(spine surgery|spinal surgery|lumbar fusion|spinal fusion|discectomy|microdiscectomy)\b/i],
    canonicalName: "Spine Surgery",
    condition: "Spinal Disc / Degenerative Spine Disorder",
    specialty: "Neurology and Neurosurgery",
    entryKind: "procedure",
    searchSynonyms: ["spinal decompression fusion", "microdiscectomy", "lumbar laminectomy"],
  },
  {
    patterns: [/\b(brain tumour surgery|brain tumor surgery|craniotomy|brain surgery)\b/i],
    canonicalName: "Brain Tumour Surgery",
    condition: "Intracranial Tumour",
    specialty: "Neurology and Neurosurgery",
    entryKind: "procedure",
    searchSynonyms: ["craniotomy brain tumor excision", "neurosurgery brain tumor resection"],
  },
  {
    patterns: [/\b(kidney transplant|renal transplant)\b/i],
    canonicalName: "Kidney Transplant",
    condition: "End-Stage Renal Disease",
    specialty: "Organ Transplantation",
    entryKind: "procedure",
    searchSynonyms: ["renal transplantation surgery", "living donor kidney transplant"],
  },
  {
    patterns: [/\b(liver transplant|hepatic transplant)\b/i],
    canonicalName: "Liver Transplant",
    condition: "End-Stage Liver Disease",
    specialty: "Organ Transplantation",
    entryKind: "procedure",
    searchSynonyms: ["living donor liver transplantation", "liver transplant package"],
  },
  {
    patterns: [/^coronary artery disease$/i, /^heart valve disorders?$/i],
    canonicalName: "Coronary Artery Disease",
    condition: "Coronary Artery Disease",
    specialty: "Cardiology and Cardiac Surgery",
    entryKind: "condition",
    searchSynonyms: ["CABG", "Angioplasty PCI", "medical cardiology management"],
    multiPathwayCondition: true,
    suggestedPathways: [
      "Angioplasty (PCI) with Stent",
      "Coronary Artery Bypass Grafting (CABG)",
      "Diagnostic Coronary Angiography",
    ],
    clarificationNote:
      "Coronary artery disease has multiple distinct treatment pathways (diagnostic angiography, angioplasty/PCI, and CABG bypass surgery). Pathways are reported separately rather than combined.",
  },
  {
    patterns: [/^breast cancer$/i, /^lung cancer$/i, /^colorectal cancer$/i, /^cancer$/i],
    canonicalName: "Oncology Condition Pathways",
    condition: "Malignant Neoplasm",
    specialty: "Oncology and Cancer Care",
    entryKind: "condition",
    searchSynonyms: ["surgical oncology", "chemotherapy cycle", "radiation therapy"],
    multiPathwayCondition: true,
    suggestedPathways: [
      "Surgical Tumour Resection",
      "Systemic Chemotherapy Protocol",
      "Radiation Therapy Course",
    ],
    clarificationNote:
      "Cancer care spans distinct clinical modalities (surgery, systemic therapy/chemotherapy, and radiotherapy) depending on stage and pathology. Distinct pathways are separated rather than combined.",
  },
  {
    patterns: [/^knee osteoarthritis$/i],
    canonicalName: "Knee Osteoarthritis",
    condition: "Knee Osteoarthritis",
    specialty: "Orthopaedics and Joint Replacement",
    entryKind: "condition",
    searchSynonyms: ["Total Knee Replacement", "Knee Arthroscopy", "Viscosupplementation"],
    multiPathwayCondition: true,
    suggestedPathways: [
      "Total Knee Replacement (TKR)",
      "Partial Knee Replacement",
      "Non-surgical Physiotherapy / Intra-articular Injection",
    ],
    clarificationNote:
      "Knee osteoarthritis may be managed non-surgically or through partial/total knee replacement depending on joint degeneration. Separate pathways are noted.",
  },
];

const DISEASE_KEYWORDS = /\b(disease|disorder|syndrome|cancer|carcinoma|tumour|tumor|arthritis|osteoarthritis|failure|diabetes|cirrhosis|infertility|stenosis|aneurysm|scoliosis)\b/i;
const PROCEDURE_KEYWORDS = /\b(surgery|operation|replacement|transplant|transplantation|graft|bypass|angioplasty|implant|therapy|resection|excision|arthroscopy|cataract|dialysis|ivf|fusion|repair|biopsy|ablation|stent|radiotherapy|chemotherapy|mastectomy|lumpectomy|prostatectomy|craniotomy|cholecystectomy|appendectomy|hysterectomy|rhinoplasty|cochlear|bariatric|lasik)\b/i;

export interface TreatmentContextHint {
  departmentId?: string;
  departmentName?: string;
  treatmentId?: string;
  isCustomQuery?: boolean;
  catalogueEntry?: {
    treatmentId: string;
    treatmentName: string;
    departmentName?: string;
    category: string;
    synonyms: string[];
    procedureType: string | null;
  };
}

export function normalizeMedicalTreatment(
  rawTreatment: string,
  rawCondition = "",
  context?: TreatmentContextHint,
): { valid: boolean; reason?: string; normalized?: NormalizedTreatment } {
  const cleanTreatment = rawTreatment.trim().replace(/\s+/g, " ");
  const cleanCondition = rawCondition.trim().replace(/\s+/g, " ");

  if (cleanTreatment.length < 2 || !/[a-zA-Z]/.test(cleanTreatment)) {
    return {
      valid: false,
      reason: "Please provide a valid medical condition, disease, treatment, or surgical procedure.",
    };
  }

  if (context?.catalogueEntry) {
    const entry = context.catalogueEntry;
    const isCondition =
      entry.category.toLowerCase() === "condition" || entry.procedureType === null;
    return {
      valid: true,
      normalized: {
        rawQuery: cleanTreatment,
        canonicalName: entry.treatmentName,
        condition: cleanCondition || (isCondition ? entry.treatmentName : ""),
        specialty: entry.departmentName || context.departmentName || "Specialised Medical & Surgical Care",
        departmentId: context.departmentId,
        departmentName: entry.departmentName || context.departmentName,
        treatmentId: entry.treatmentId,
        isCustomQuery: false,
        entryKind: isCondition ? "condition" : "procedure",
        searchSynonyms: entry.synonyms.length > 0 ? entry.synonyms : [entry.treatmentName],
        clarificationNeeded: isCondition,
        clarificationNote: isCondition
          ? `"${entry.treatmentName}" is a medical condition that may involve surgical or non-surgical pathways depending on staging and clinician review.`
          : null,
        clarificationOptions: [],
        multiPathwayCondition: isCondition,
        suggestedPathways: [],
      },
    };
  }

  if (!context?.isCustomQuery) {
    for (const rule of TREATMENT_HINTS) {
      if (rule.patterns.some((rx) => rx.test(cleanTreatment))) {
        const effectiveName =
          rule.canonicalName === "Oncology Condition Pathways" ? cleanTreatment : rule.canonicalName;
        const effectiveCondition =
          cleanCondition ||
          (rule.canonicalName === "Oncology Condition Pathways" ? cleanTreatment : rule.condition);

        return {
          valid: true,
          normalized: {
            rawQuery: cleanTreatment,
            canonicalName: effectiveName,
            condition: effectiveCondition,
            specialty: context?.departmentName || rule.specialty,
            departmentId: context?.departmentId,
            departmentName: context?.departmentName,
            treatmentId: context?.treatmentId,
            isCustomQuery: false,
            entryKind: rule.entryKind,
            searchSynonyms: rule.searchSynonyms,
            clarificationNeeded:
              rule.entryKind === "ambiguous" || Boolean(rule.multiPathwayCondition),
            clarificationNote: rule.clarificationNote || null,
            clarificationOptions: rule.clarificationOptions || [],
            multiPathwayCondition: Boolean(rule.multiPathwayCondition),
            suggestedPathways: rule.suggestedPathways || [],
          },
        };
      }
    }
  }

  // Dynamic fallback for ANY custom or previously unseen medical term / disease / procedure
  const looksLikeProcedure = PROCEDURE_KEYWORDS.test(cleanTreatment);
  const looksLikeDisease = !looksLikeProcedure && DISEASE_KEYWORDS.test(cleanTreatment);

  return {
    valid: true,
    normalized: {
      rawQuery: cleanTreatment,
      canonicalName: cleanTreatment,
      condition: cleanCondition || (looksLikeDisease ? cleanTreatment : ""),
      specialty: context?.departmentName || "Specialised Medical & Surgical Care",
      departmentId: context?.departmentId,
      departmentName: context?.departmentName,
      treatmentId: context?.treatmentId,
      isCustomQuery: Boolean(context?.isCustomQuery),
      entryKind: looksLikeDisease ? "condition" : "procedure",
      searchSynonyms: cleanCondition ? [cleanTreatment, cleanCondition] : [cleanTreatment],
      clarificationNeeded: looksLikeDisease,
      clarificationNote: looksLikeDisease
        ? `"${cleanTreatment}" is a medical condition that may involve distinct surgical or non-surgical treatment pathways. Published pathway costs are kept separate where applicable.`
        : null,
      clarificationOptions: [],
      multiPathwayCondition: looksLikeDisease,
      suggestedPathways: [],
    },
  };
}
