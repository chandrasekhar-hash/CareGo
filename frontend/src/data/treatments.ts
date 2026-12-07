export type SpecialtyCategory =
  | "Cardiology and Cardiac Surgery"
  | "Orthopaedics and Joint Replacement"
  | "Oncology and Cancer Care"
  | "Organ Transplantation"
  | "Neurology and Neurosurgery"
  | "Fertility and IVF"
  | "Dental Care"
  | "Cosmetic and Reconstructive Surgery";

export type TreatmentEntryKind = "Condition" | "Procedure" | "Condition & Procedure" | "Evaluation";

export type SurgicalType = "Surgical" | "Non-surgical" | "Surgical & Non-surgical";

export interface SpecialtyMeta {
  id: string;
  name: SpecialtyCategory;
  shortName: string;
  hospitalTag: string;
  intro: string;
  commonConditions: string[];
  commonProcedures: string[];
}

export interface TreatmentFaq {
  question: string;
  answer: string;
}

export interface TreatmentItem {
  id: string;
  slug: string;
  name: string;
  specialty: SpecialtyCategory;
  entryKind: TreatmentEntryKind;
  surgicalType: SurgicalType;
  summary: string;
  overview: string[];
  commonSymptoms: string[];
  diagnosisAndEvaluation: string[];
  treatmentPathways: {
    surgical: string;
    nonSurgical: string;
    clinicalNote: string;
  };
  costFactors: string[];
  faqs: TreatmentFaq[];
  searchKeywords: string[];
  relatedSlugs: string[];
  costBenchmarkId: string;
  featuredOnHome?: boolean;
}

export const MEDICAL_CONTENT_DISCLAIMER =
  "CareGo provides medical travel coordination and informational resources. Medical diagnosis, treatment recommendations and clinical decisions must be made by qualified healthcare professionals.";

export const specialtyDirectory: SpecialtyMeta[] = [
  {
    id: "cardiology",
    name: "Cardiology and Cardiac Surgery",
    shortName: "Cardiology",
    hospitalTag: "Cardiology",
    intro:
      "Evaluation and management of coronary artery disease, valve disorders, and structural heart conditions through medical, catheter-based, or surgical care.",
    commonConditions: ["Coronary Artery Disease", "Heart Valve Disorders"],
    commonProcedures: ["Coronary Artery Bypass Surgery (CABG)", "Angioplasty (PCI)"],
  },
  {
    id: "orthopaedics",
    name: "Orthopaedics and Joint Replacement",
    shortName: "Orthopaedics",
    hospitalTag: "Orthopaedics",
    intro:
      "Assessment of degenerative joint disease, hip pathology, and spinal alignment, spanning physiotherapy, joint preservation, and joint replacement surgery.",
    commonConditions: ["Knee Osteoarthritis", "Hip Joint Disorders", "Spine Conditions"],
    commonProcedures: ["Total Knee Replacement", "Total Hip Replacement", "Spine Surgery"],
  },
  {
    id: "oncology",
    name: "Oncology and Cancer Care",
    shortName: "Oncology",
    hospitalTag: "Oncology",
    intro:
      "Multidisciplinary cancer evaluation combining pathology, imaging, surgical oncology, systemic chemotherapy, targeted therapy, and radiation oncology.",
    commonConditions: ["Breast Cancer", "Lung Cancer", "Colorectal Cancer", "Blood Cancers"],
    commonProcedures: ["Cancer Surgery", "Chemotherapy", "Radiotherapy"],
  },
  {
    id: "organ-transplantation",
    name: "Organ Transplantation",
    shortName: "Transplantation",
    hospitalTag: "Organ Transplants",
    intro:
      "Pre-transplant clinical workup, compatibility and regulatory review, surgical transplantation, and long-term immunosuppression follow-up.",
    commonConditions: ["End-Stage Renal Disease (Evaluation)", "Advanced Liver Disease (Evaluation)"],
    commonProcedures: ["Kidney Transplant", "Liver Transplant"],
  },
  {
    id: "neurology",
    name: "Neurology and Neurosurgery",
    shortName: "Neurology",
    hospitalTag: "Neurology",
    intro:
      "Diagnostic and surgical pathways for brain tumours, spinal nerve compression, and selected neurological disorders requiring specialist imaging and care.",
    commonConditions: ["Brain Tumours", "Selected Neurological Conditions", "Spinal Disorders"],
    commonProcedures: ["Brain and Spine Surgery"],
  },
  {
    id: "fertility",
    name: "Fertility and IVF",
    shortName: "Fertility and IVF",
    hospitalTag: "Fertility and IVF",
    intro:
      "Comprehensive fertility investigations and assisted reproduction treatments tailored to individual clinical findings and regulatory criteria.",
    commonConditions: ["Infertility Evaluation"],
    commonProcedures: ["IVF", "ICSI", "Assisted Reproductive Treatment"],
  },
  {
    id: "dental",
    name: "Dental Care",
    shortName: "Dental Care",
    hospitalTag: "Dental Care",
    intro:
      "Restorative dentistry, dental implants, oral surgery, and full-mouth rehabilitation planned using 3D dental imaging and bite assessment.",
    commonConditions: ["Tooth Loss & Bite Wear", "Impacted Teeth & Jaw Conditions"],
    commonProcedures: [
      "Dental Implants",
      "Full-Mouth Rehabilitation",
      "Oral Surgery",
      "Restorative Dentistry",
    ],
  },
  {
    id: "cosmetic-reconstructive",
    name: "Cosmetic and Reconstructive Surgery",
    shortName: "Cosmetic & Reconstructive",
    hospitalTag: "Reconstructive Surgery",
    intro:
      "Reconstructive procedures to restore form and function after trauma, burns, or surgery, alongside elective aesthetic procedures following clinical assessment.",
    commonConditions: ["Post-Burn Scarring & Contractures", "Post-Trauma or Post-Surgical Defects"],
    commonProcedures: ["Reconstructive Surgery", "Cosmetic Procedures", "Burn Reconstruction"],
  },
];

export const specialtyCategories: SpecialtyCategory[] = specialtyDirectory.map((s) => s.name);

export const treatments: TreatmentItem[] = [
  // ==================== 1. CARDIOLOGY ====================
  {
    id: "coronary-artery-disease",
    slug: "coronary-artery-disease",
    name: "Coronary Artery Disease",
    specialty: "Cardiology and Cardiac Surgery",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Narrowing or blockage of the coronary arteries that supply blood to the heart muscle, evaluated through cardiac imaging and functional testing.",
    overview: [
      "Coronary artery disease (CAD) develops when fatty plaques gradually build up inside the coronary arteries, reducing oxygen-rich blood flow to the heart muscle.",
      "Reduced blood supply can limit physical stamina, cause chest discomfort during exertion, or increase the risk of acute cardiac events if an artery becomes severely narrowed.",
      "Patients often seek specialist cardiac evaluation abroad to obtain a structured second opinion, review coronary angiography findings, or plan medical, catheter-based, or surgical management.",
    ],
    commonSymptoms: [
      "Pressure, tightness, or discomfort in the chest during physical exertion or stress (angina)",
      "Shortness of breath during routine activity or climbing stairs",
      "Unusual fatigue, dizziness, or discomfort radiating to the arm, neck, jaw, or back",
      "Some individuals experience minimal or no symptoms until identified during diagnostic testing",
    ],
    diagnosisAndEvaluation: [
      "Resting or exercise electrocardiogram (ECG) and blood lipid/cardiac marker panels",
      "Transthoracic echocardiogram (ECHO) to assess heart pumping function and valves",
      "CT coronary angiogram or invasive coronary angiography to map vessel narrowing",
      "Actual diagnostic tests depend on clinical history, stability, and the cardiologist's assessment",
    ],
    treatmentPathways: {
      nonSurgical:
        "Lifestyle modification, risk-factor control (blood pressure, diabetes, cholesterol), and prescribed cardiac medications to reduce symptoms and protect heart function.",
      surgical:
        "Depending on vessel anatomy and blockage severity, specialists may consider catheter-based Angioplasty (PCI) with stenting or Coronary Artery Bypass Surgery (CABG).",
      clinicalNote:
        "The appropriate pathway is determined by a qualified cardiologist and cardiac surgery team after reviewing angiogram images and overall health.",
    },
    costFactors: [
      "Whether management involves medical therapy, single/multi-vessel PCI, or bypass surgery",
      "Choice of hospital and cardiac ICU infrastructure",
      "Cardiologist and cardiothoracic surgeon team fees",
      "Type and number of coronary stents or surgical grafts/consumables",
      "Room category, total ICU/ward stay duration, and pre-operative diagnostic workup",
      "Post-procedure cardiac rehabilitation and follow-up monitoring",
    ],
    faqs: [
      {
        question: "Does coronary artery disease always require bypass surgery?",
        answer:
          "No. Many patients are managed with medication and lifestyle care or catheter-based angioplasty. Surgical bypass is typically considered for specific multi-vessel or complex blockages after specialist review.",
      },
      {
        question: "What records help a cardiologist review a case remotely?",
        answer:
          "Recent coronary angiography DICOM images and written reports, echocardiogram summaries, ECGs, blood test results, and a list of current medications.",
      },
    ],
    searchKeywords: ["cad", "heart blockage", "angina", "heart bypass", "ischemic heart disease"],
    relatedSlugs: ["heart-bypass", "angioplasty", "heart-valve-disorders"],
    costBenchmarkId: "coronary-artery-disease",
  },
  {
    id: "heart-valve-disorders",
    slug: "heart-valve-disorders",
    name: "Heart Valve Disorders",
    specialty: "Cardiology and Cardiac Surgery",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Conditions affecting the opening (stenosis) or closing (regurgitation) of one or more heart valves, evaluated by cardiology and cardiothoracic teams.",
    overview: [
      "The heart relies on four valves (aortic, mitral, tricuspid, and pulmonary) to keep blood moving forward in one direction.",
      "When a valve becomes stiff and narrowed (stenosis) or fails to close tightly (regurgitation), the heart must work harder to pump blood effectively.",
      "Patients seek specialist evaluation to monitor mild valve changes over time or assess eligibility for catheter-based or surgical valve repair or replacement.",
    ],
    commonSymptoms: [
      "Shortness of breath during exertion or when lying flat",
      "Reduced exercise tolerance, fatigue, or lightheadedness",
      "Noticeable irregular heartbeat or palpitations",
      "Swelling in the ankles, feet, or abdomen in more advanced cases",
    ],
    diagnosisAndEvaluation: [
      "Detailed transthoracic or transoesophageal echocardiogram (TEE) to measure valve function",
      "Electrocardiogram (ECG) and chest imaging",
      "Cardiac CT or coronary angiography prior to any planned intervention",
      "Exact evaluation depends on which valve is affected and overall health status",
    ],
    treatmentPathways: {
      nonSurgical:
        "Periodic echocardiographic monitoring and medications to manage fluid balance, blood pressure, or heart rhythm when valve disease is mild or stable.",
      surgical:
        "Open or minimally invasive surgical valve repair or replacement (mechanical or tissue prosthesis), or transcatheter procedures (such as TAVI/TAVR) in selected candidates.",
      clinicalNote:
        "Suitability for repair, replacement, or transcatheter intervention is decided solely by a qualified multidisciplinary heart team.",
    },
    costFactors: [
      "Repair vs. mechanical or biological prosthetic valve vs. transcatheter valve device",
      "Hospital cardiac surgical unit and ICU duration",
      "Surgeon, cardiologist, and cardiac anaesthesia fees",
      "Pre-operative imaging (TEE, cardiac CT, angiogram) and lab tests",
      "Room class, inpatient stay, and anticoagulation follow-up requirements",
    ],
    faqs: [
      {
        question: "Can heart valves be repaired instead of replaced?",
        answer:
          "Depending on valve anatomy and disease severity—particularly for certain mitral valve conditions—a surgeon may evaluate whether repair is feasible rather than replacement.",
      },
      {
        question: "Does CareGo supply valve cost estimates directly?",
        answer:
          "No. Because prosthetic valve types and surgical vs. transcatheter approaches vary widely, final estimates must be issued directly by the treating hospital.",
      },
    ],
    searchKeywords: ["aortic stenosis", "mitral regurgitation", "valve replacement", "tavi", "tavr"],
    relatedSlugs: ["coronary-artery-disease", "heart-bypass"],
    costBenchmarkId: "heart-valve-disorders",
  },
  {
    id: "heart-bypass",
    slug: "heart-bypass",
    name: "Coronary Artery Bypass Surgery (CABG)",
    specialty: "Cardiology and Cardiac Surgery",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Surgical procedure creating new pathways for blood flow around blocked coronary arteries, assessed by a cardiothoracic team.",
    overview: [
      "Coronary artery bypass grafting (CABG) uses healthy blood vessels taken from the chest wall, leg, or arm to reroute blood around narrowed or blocked coronary arteries.",
      "By restoring blood flow to oxygen-deprived heart muscle, the procedure aims to relieve angina symptoms and support cardiac function in carefully selected patients.",
      "International patients often coordinate CABG evaluations to compare hospital experience, surgical approaches, and complete inpatient care plans.",
    ],
    commonSymptoms: [
      "Patients evaluated for CABG often have documented multi-vessel coronary artery disease, recurrent chest pain, or breathlessness",
      "Some candidates are referred following an abnormal stress test or angiogram showing high-risk blockages",
      "Symptom severity does not always match blockage extent; diagnostic imaging guides assessment",
    ],
    diagnosisAndEvaluation: [
      "Recent coronary angiography (CD/DICOM and written report)",
      "Echocardiogram assessing left ventricular ejection fraction and valve status",
      "Blood panels (kidney function, HbA1c, coagulation, infection screening)",
      "Pulmonary, carotid, and dental clearance where indicated by the surgical team",
    ],
    treatmentPathways: {
      nonSurgical:
        "Optimised cardiac medical therapy or percutaneous coronary intervention (angioplasty) when surgical bypass is not required or carries excessive risk.",
      surgical:
        "Conventional on-pump CABG, off-pump (beating-heart) CABG, or minimally invasive single/multi-vessel bypass depending on patient anatomy and surgical expertise.",
      clinicalNote:
        "Whether CABG is appropriate—and which surgical technique to use—must be determined by a cardiothoracic surgeon and cardiologist.",
    },
    costFactors: [
      "Hospital tier and dedicated cardiac ICU capabilities",
      "Cardiothoracic surgeon, anaesthetist, and perfusionist fees",
      "Number of grafts and whether valve repair or IABP support is required",
      "ICU days, ward room category, and total length of stay",
      "Pre-op diagnostics, blood products, medicines, and cardiac rehab follow-up",
    ],
    faqs: [
      {
        question: "How long do patients typically remain in India for CABG?",
        answer:
          "Hospital stay and pre-travel recovery windows vary significantly by age, cardiac recovery, and medical fitness for flying. Only the treating cardiac team can advise on safe travel timing.",
      },
      {
        question: "Why does CareGo show public tariff notes rather than fixed CABG prices?",
        answer:
          "Government reimbursement tariffs (like CGHS) differ from international self-pay hospital packages, so exact quotes must be confirmed by the hospital after reviewing angiograms.",
      },
    ],
    searchKeywords: ["cabg", "heart bypass", "bypass surgery", "open heart surgery", "coronary bypass"],
    relatedSlugs: ["coronary-artery-disease", "angioplasty", "heart-valve-disorders"],
    costBenchmarkId: "heart-bypass",
    featuredOnHome: true,
  },
  {
    id: "angioplasty",
    slug: "angioplasty",
    name: "Angioplasty (PCI)",
    specialty: "Cardiology and Cardiac Surgery",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Catheter-based coronary procedure using a tiny balloon and usually a stent to widen narrowed heart arteries.",
    overview: [
      "Percutaneous coronary intervention (PCI), commonly called coronary angioplasty, accesses the heart arteries through a thin catheter placed in the wrist or groin.",
      "A small balloon widens the narrowed arterial segment and a mesh stent is typically placed to help keep the artery open.",
      "Patients seek evaluation for PCI to manage localised coronary blockages without open-chest surgery when clinically appropriate.",
    ],
    commonSymptoms: [
      "Evaluated in patients experiencing exertional chest tightness, shortness of breath, or documented single/limited-vessel ischaemia",
      "May follow an abnormal stress test or diagnostic coronary angiogram",
    ],
    diagnosisAndEvaluation: [
      "Diagnostic coronary angiogram identifying vessel location and calcification",
      "ECG, echocardiogram, and baseline kidney/coagulation blood tests",
      "Review of bleeding risk and ability to take dual antiplatelet therapy",
      "Final procedural plan depends on interventional cardiologist review",
    ],
    treatmentPathways: {
      nonSurgical:
        "Guideline-directed cardiac medications and risk-factor management for stable, non-critical lesions.",
      surgical:
        "Catheter-based balloon angioplasty with drug-eluting stent placement (radial or femoral approach), or surgical CABG if anatomy is unsuitable for PCI.",
      clinicalNote:
        "Choice of medical therapy, PCI, or bypass surgery is made by qualified cardiology specialists.",
    },
    costFactors: [
      "Number and type of drug-eluting stents required",
      "Use of intravascular imaging (IVUS/OCT) or atherectomy devices if needed",
      "Cath lab time, interventional cardiologist fees, and ICU/ward stay",
      "Room category, medications, and post-procedure follow-up tests",
    ],
    faqs: [
      {
        question: "How many stents might be needed?",
        answer:
          "Stent count depends entirely on the number and length of narrowed coronary segments confirmed during angiography.",
      },
    ],
    searchKeywords: ["pci", "stent", "coronary angioplasty", "ptca", "heart stent"],
    relatedSlugs: ["coronary-artery-disease", "heart-bypass"],
    costBenchmarkId: "angioplasty",
  },

  // ==================== 2. ORTHOPAEDICS ====================
  {
    id: "knee-osteoarthritis",
    slug: "knee-osteoarthritis",
    name: "Knee Osteoarthritis",
    specialty: "Orthopaedics and Joint Replacement",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Gradual wear of knee joint cartilage causing stiffness and discomfort during walking or stairs, managed through conservative or surgical care.",
    overview: [
      "Knee osteoarthritis is a degenerative joint condition in which the smooth cartilage cushioning the ends of the knee bones gradually wears down.",
      "As cartilage thins, joint friction and inflammation can develop, affecting walking distance, stair climbing, and daily independence.",
      "Patients often research treatment options abroad when persistent symptoms interfere with mobility despite physiotherapy or pain management.",
    ],
    commonSymptoms: [
      "Aching or stiffness in the knee, often more noticeable after rest or prolonged walking",
      "Swelling around the joint or a grinding/creaking sensation during movement",
      "Difficulty bending or straightening the knee fully, or discomfort on stairs",
      "Gradual change in leg alignment (bowing) in advanced joint wear",
    ],
    diagnosisAndEvaluation: [
      "Weight-bearing standing X-rays of both knees (AP, lateral, and skyline views)",
      "Physical examination of joint stability, range of motion, and gait",
      "MRI scan in selected cases where ligament or meniscal injury is suspected",
      "Assessment depends on symptom severity and the orthopaedic specialist's examination",
    ],
    treatmentPathways: {
      nonSurgical:
        "Targeted physiotherapy, muscle strengthening, weight management, assistive bracing, oral/topical medications, and clinician-guided joint injections.",
      surgical:
        "Partial (unicompartmental) or Total Knee Replacement when advanced joint damage causes persistent pain and functional limitation despite non-surgical measures.",
      clinicalNote:
        "An orthopaedic surgeon evaluates X-rays alongside symptoms before discussing whether surgery is appropriate.",
    },
    costFactors: [
      "Conservative rehabilitation vs. unilateral or bilateral joint replacement",
      "Hospital facility, surgeon fees, and anaesthesia charges",
      "Prosthetic knee implant type and surgical technology (conventional vs. navigated/robotic)",
      "Room category, inpatient stay, and post-operative physiotherapy sessions",
    ],
    faqs: [
      {
        question: "Does knee osteoarthritis always lead to knee replacement?",
        answer:
          "No. Many people manage mild or moderate osteoarthritis effectively with physiotherapy, exercise, weight support, and targeted medications.",
      },
      {
        question: "What imaging is most useful before speaking with an orthopaedic team?",
        answer:
          "Recent standing (weight-bearing) X-rays of the knee are usually the primary starting image clinicians ask to review.",
      },
    ],
    searchKeywords: ["knee arthritis", "osteoarthritis", "knee pain", "total knee replacement"],
    relatedSlugs: ["knee-replacement", "hip-joint-disorders"],
    costBenchmarkId: "knee-replacement",
  },
  {
    id: "hip-joint-disorders",
    slug: "hip-joint-disorders",
    name: "Hip Joint Disorders",
    specialty: "Orthopaedics and Joint Replacement",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Conditions including hip osteoarthritis, avascular necrosis, and structural hip damage evaluated for preservation or joint replacement.",
    overview: [
      "Hip joint disorders encompass degenerative osteoarthritis, avascular necrosis (AVN, reduced blood supply to the femoral head), inflammatory arthritis, and post-traumatic joint wear.",
      "Because the hip supports body weight during every step, joint deterioration often causes groin pain, stiffness, and limping.",
      "Patients seek specialist orthopaedic evaluation to clarify whether hip-preserving measures or surgical hip replacement are indicated.",
    ],
    commonSymptoms: [
      "Deep aching in the groin, outer thigh, or buttock during walking or standing",
      "Stiffness when putting on shoes, socks, or rising from a chair",
      "Reduced hip rotation or a noticeable limp over time",
    ],
    diagnosisAndEvaluation: [
      "Pelvis and hip X-rays to assess joint space and bone contour",
      "MRI of the hips (especially important when evaluating early avascular necrosis)",
      "Blood screening if inflammatory or infectious causes are being ruled out",
      "Evaluation is tailored by the orthopaedic specialist to each patient",
    ],
    treatmentPathways: {
      nonSurgical:
        "Physiotherapy, load modification, mobility aids, and symptom-directed medication in early-stage joint conditions.",
      surgical:
        "Core decompression in selected early AVN cases, or Total Hip Replacement when the joint surface is severely damaged.",
      clinicalNote:
        "Only a qualified orthopaedic specialist can recommend hip preservation versus replacement.",
    },
    costFactors: [
      "Unilateral vs. bilateral hip evaluation and surgical scope",
      "Implant bearing material (ceramic, cross-linked polyethylene, uncemented vs. cemented)",
      "Hospital class, surgeon fees, and physiotherapy duration",
      "Pre-op MRI/X-rays, medical clearance tests, and post-discharge rehabilitation",
    ],
    faqs: [
      {
        question: "Why is MRI often requested for hip disorders like AVN?",
        answer:
          "MRI detects early bone blood-supply changes before they become clearly visible on standard X-rays.",
      },
    ],
    searchKeywords: ["hip arthritis", "avn", "avascular necrosis", "hip pain", "hip replacement"],
    relatedSlugs: ["hip-replacement", "knee-osteoarthritis"],
    costBenchmarkId: "hip-replacement",
  },
  {
    id: "knee-replacement",
    slug: "knee-replacement",
    name: "Total Knee Replacement",
    specialty: "Orthopaedics and Joint Replacement",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Surgical resurfacing of worn knee joint bones with prosthetic components following specialist orthopaedic assessment.",
    overview: [
      "Total knee replacement (total knee arthroplasty) removes damaged cartilage and bone surfaces at the knee joint and fits shaped metal and medical-grade polymer implants.",
      "The procedure is typically considered for advanced osteoarthritis or inflammatory arthritis when pain severely limits walking or sleep despite non-surgical treatment.",
      "International patients frequently evaluate hospitals in India for structured surgical packages and supervised inpatient physiotherapy.",
    ],
    commonSymptoms: [
      "Considered when advanced knee pain, stiffness, or deformity persists despite physiotherapy and medications",
      "Difficulty walking short distances, climbing stairs, or standing comfortably",
    ],
    diagnosisAndEvaluation: [
      "Weight-bearing knee X-rays and full-limb alignment views",
      "Medical fitness screening (ECG, echocardiogram, blood count, HbA1c, kidney/liver profile)",
      "Review of bone density, infection risk, and prior knee surgeries",
      "Final surgical clearance is determined by the orthopaedic and anaesthesia teams",
    ],
    treatmentPathways: {
      nonSurgical:
        "Continued physiotherapy, bracing, and analgesia if surgery is not desired or medically deferred.",
      surgical:
        "Unilateral or staged/simultaneous bilateral Total Knee Replacement, using conventional instrumentation or computer-navigated / robotic assistance where clinically selected.",
      clinicalNote:
        "Implant brand, unilateral vs. bilateral timing, and surgical technique are decided by the treating orthopaedic surgeon.",
    },
    costFactors: [
      "Single knee (unilateral) vs. both knees (bilateral)",
      "Prosthetic implant model and fixation materials",
      "Conventional vs. robotic-assisted or computer-navigated surgical setup",
      "Hospital room category, inpatient days, and inpatient/outpatient physiotherapy",
      "Pre-surgical medical clearance tests and post-op blood-thinner medications",
    ],
    faqs: [
      {
        question: "How long do international patients usually stay after knee replacement?",
        answer:
          "Hospital inpatient stays typically last several days followed by supervised physiotherapy before flying. The surgeon determines when air travel is safe based on mobility and clot prevention.",
      },
      {
        question: "Are knee implant costs included in hospital estimates?",
        answer:
          "Some hospital packages bundle a standard implant while others itemise implants separately—CareGo encourages checking inclusions and exclusions explicitly.",
      },
    ],
    searchKeywords: ["tkr", "knee arthroplasty", "knee osteoarthritis", "robotic knee"],
    relatedSlugs: ["knee-osteoarthritis", "hip-replacement"],
    costBenchmarkId: "knee-replacement",
    featuredOnHome: true,
  },
  {
    id: "hip-replacement",
    slug: "hip-replacement",
    name: "Total Hip Replacement",
    specialty: "Orthopaedics and Joint Replacement",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Surgical replacement of a damaged hip socket and femoral head with prosthetic components to restore joint mechanics.",
    overview: [
      "Total hip replacement (total hip arthroplasty) replaces the worn ball-and-socket surfaces of the hip with artificial prosthetic implants.",
      "It is evaluated for severe hip osteoarthritis, avascular necrosis, rheumatoid hip involvement, or certain hip fractures.",
      "Pre-operative planning assesses bone quality, limb length, and medical fitness to support safe mobilisation after surgery.",
    ],
    commonSymptoms: [
      "Evaluated when chronic hip or groin pain and stiffness restrict daily walking or rest despite conservative care",
    ],
    diagnosisAndEvaluation: [
      "Standardised pelvis and hip X-rays (and MRI if AVN or soft-tissue detail is needed)",
      "Pre-anaesthetic cardiac, blood sugar, and infection screening",
      "Assessment of spine alignment and bone strength",
    ],
    treatmentPathways: {
      nonSurgical:
        "Physiotherapy, assistive walking devices, and anti-inflammatory regimens for milder symptoms.",
      surgical:
        "Total hip arthroplasty (posterior, lateral, or anterior surgical approaches) using cemented, uncemented, or hybrid fixation.",
      clinicalNote:
        "Surgical approach and bearing surface choice depend on patient anatomy and surgeon judgement.",
    },
    costFactors: [
      "Unilateral vs. bilateral surgery",
      "Implant system and ceramic/polyethylene bearing components",
      "Hospital facility, surgeon fees, and operating theatre charges",
      "Inpatient stay duration, physiotherapy, and travel recovery planning",
    ],
    faqs: [
      {
        question: "What determines cemented vs. uncemented hip implants?",
        answer:
          "Orthopaedic surgeons evaluate age, bone density, and femoral canal shape before selecting fixation methods.",
      },
    ],
    searchKeywords: ["thr", "hip arthroplasty", "hip joint disorders", "avn surgery"],
    relatedSlugs: ["hip-joint-disorders", "knee-replacement"],
    costBenchmarkId: "hip-replacement",
  },
  {
    id: "spine-surgery",
    slug: "spine-surgery",
    name: "Spine Conditions and Surgery",
    specialty: "Orthopaedics and Joint Replacement",
    entryKind: "Condition & Procedure",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Evaluation and surgical or conservative management for herniated discs, spinal stenosis, and degenerative spine conditions.",
    overview: [
      "Spinal conditions such as lumbar disc herniation, cervical spondylosis, spinal stenosis, and spondylolisthesis can irritate or compress spinal nerves.",
      "Many spine symptoms improve with structured physiotherapy and non-surgical care, while surgical decompression or stabilisation may be considered when nerve compression persists or causes progressive weakness.",
      "Coordinated orthopaedic spine and neurosurgical teams review MRI scans alongside physical examination findings.",
    ],
    commonSymptoms: [
      "Back or neck pain that radiates into an arm or leg (sciatica or radiculopathy)",
      "Numbness, tingling, or heaviness in the limbs",
      "Cramping or leg fatigue when standing or walking short distances",
      "Progressive limb weakness or bowel/bladder changes require urgent local medical attention",
    ],
    diagnosisAndEvaluation: [
      "High-resolution MRI of the cervical, thoracic, or lumbar spine",
      "Standing flexion-extension X-rays or CT scans to check bone alignment",
      "Neurological examination and nerve conduction / EMG studies if needed",
      "Diagnostic scope depends on symptom location and specialist findings",
    ],
    treatmentPathways: {
      nonSurgical:
        "Physiotherapy, posture and core rehabilitation, neuropathic pain medication, and image-guided epidural or nerve root injections.",
      surgical:
        "Microdiscectomy, endoscopic decompression, laminectomy, or single/multi-level spinal fusion when nerve compression or instability warrants surgery.",
      clinicalNote:
        "Spine surgery decisions must weigh imaging against physical symptoms under specialist guidance.",
    },
    costFactors: [
      "Decompression/microdiscectomy vs. instrumented spinal fusion",
      "Number of spinal levels treated and implant/rod/cage hardware",
      "Use of surgical microscope, neuromonitoring, or navigation systems",
      "Hospital room class, inpatient rehabilitation, and length of stay",
    ],
    faqs: [
      {
        question: "Is spine surgery the first step for a slipped disc?",
        answer:
          "Often no. Many disc herniations are initially managed conservatively unless severe nerve compression, persistent pain, or neurological deficits are present.",
      },
    ],
    searchKeywords: ["slipped disc", "sciatica", "spinal fusion", "discectomy", "laminectomy", "back surgery"],
    relatedSlugs: ["spinal-disorders", "brain-and-spine-surgery"],
    costBenchmarkId: "spine-surgery",
    featuredOnHome: true,
  },

  // ==================== 3. ONCOLOGY ====================
  {
    id: "breast-cancer",
    slug: "breast-cancer",
    name: "Breast Cancer",
    specialty: "Oncology and Cancer Care",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Multidisciplinary breast cancer evaluation integrating histopathology, receptor testing, surgery, systemic therapy, and radiotherapy.",
    overview: [
      "Breast cancer arises from abnormal cell growth in breast tissue and encompasses several biological subtypes defined by hormone receptors (ER/PR) and HER2 status.",
      "Modern oncology care is planned through multidisciplinary tumour boards involving surgical, medical, and radiation oncologists.",
      "Patients seek international evaluation for coordinated tumour-board reviews, breast-conserving or reconstructive surgery, and targeted systemic or radiation protocols.",
    ],
    commonSymptoms: [
      "A new lump or thickening in the breast or underarm area",
      "Changes in breast skin texture (dimpling), size, shape, or nipple appearance",
      "Unexplained nipple discharge; early breast cancers may also be detected on screening imaging without symptoms",
    ],
    diagnosisAndEvaluation: [
      "Diagnostic mammogram and breast ultrasound (or breast MRI)",
      "Core needle biopsy with complete histopathology and ER/PR/HER2 immunohistochemistry",
      "Staging scans (such as CT or PET-CT) when clinically indicated",
      "Exact staging and biomarker tests depend on the oncology team",
    ],
    treatmentPathways: {
      nonSurgical:
        "Neoadjuvant or adjuvant chemotherapy, endocrine (hormone) therapy, HER2-targeted biologics, immunotherapy where indicated, and radiotherapy.",
      surgical:
        "Breast-conserving surgery (lumpectomy) with sentinel lymph node biopsy, or mastectomy with or without immediate/delayed breast reconstruction.",
      clinicalNote:
        "Sequencing of systemic therapy, surgery, and radiation is determined by a multidisciplinary oncology team.",
    },
    costFactors: [
      "Pathology/biomarker re-testing and staging PET-CT imaging",
      "Surgical scope (lumpectomy vs. mastectomy and reconstruction)",
      "Number of chemotherapy/targeted therapy cycles and drug protocols",
      "Radiotherapy sessions and hospital stay duration",
    ],
    faqs: [
      {
        question: "Why can't CareGo give a single fixed price for breast cancer care?",
        answer:
          "Treatment plans vary greatly depending on cancer stage, ER/PR/HER2 receptor status, surgical choice, and whether targeted drugs or radiation are needed.",
      },
    ],
    searchKeywords: ["breast tumour", "mammogram", "lumpectomy", "mastectomy", "oncology"],
    relatedSlugs: ["cancer-surgery", "chemotherapy", "radiotherapy"],
    costBenchmarkId: "oncology-pathways",
    featuredOnHome: true,
  },
  {
    id: "lung-cancer",
    slug: "lung-cancer",
    name: "Lung Cancer",
    specialty: "Oncology and Cancer Care",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Evaluation of lung malignancies requiring tissue biopsy, molecular profiling, staging scans, and multimodal oncology planning.",
    overview: [
      "Lung cancer includes non-small cell lung cancer (NSCLC) and small cell lung cancer (SCLC), each managed along distinct clinical pathways.",
      "Molecular biomarker testing (such as EGFR, ALK, ROS1, PD-L1) plays a central role in identifying whether targeted oral therapies or immunotherapy may apply.",
      "Patients seek specialist oncology centres for integrated molecular diagnostics, thoracic surgery, precision radiotherapy, and systemic care.",
    ],
    commonSymptoms: [
      "Persistent cough or change in a chronic cough",
      "Shortness of breath, chest discomfort, hoarseness, or coughing up blood",
      "Unintended weight loss or fatigue; persistent symptoms require prompt clinical evaluation",
    ],
    diagnosisAndEvaluation: [
      "Contrast CT chest/abdomen and whole-body PET-CT / brain MRI staging",
      "Bronchoscopy, EBUS, or CT-guided biopsy for tissue pathology",
      "Next-generation sequencing (NGS) / molecular mutation and PD-L1 testing",
      "Pulmonary function testing prior to any thoracic surgery or radiation",
    ],
    treatmentPathways: {
      nonSurgical:
        "Targeted therapy for actionable mutations, immunotherapy, systemic chemotherapy, and stereotactic (SBRT) or conventional radiotherapy.",
      surgical:
        "Video-assisted (VATS), robotic, or open lobectomy/resection for medically operable early-stage disease.",
      clinicalNote:
        "Treatment selection relies strictly on confirmed histology, molecular biomarkers, stage, and lung reserve.",
    },
    costFactors: [
      "Molecular/NGS genomic testing and PET-CT staging",
      "Thoracic surgical approach and ICU stay vs. radiation or systemic cycles",
      "Specific targeted or immunotherapy agents prescribed",
      "Pulmonary supportive care and follow-up imaging",
    ],
    faqs: [
      {
        question: "Why is molecular testing important in lung cancer evaluation?",
        answer:
          "Biomarker results help medical oncologists determine whether targeted therapies or immunotherapy may be suitable options alongside or instead of conventional chemotherapy.",
      },
    ],
    searchKeywords: ["nsclc", "sclc", "pulmonary tumour", "thoracic oncology"],
    relatedSlugs: ["cancer-surgery", "chemotherapy", "radiotherapy"],
    costBenchmarkId: "oncology-pathways",
  },
  {
    id: "colorectal-cancer",
    slug: "colorectal-cancer",
    name: "Colorectal Cancer",
    specialty: "Oncology and Cancer Care",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Malignancies of the colon or rectum evaluated via colonoscopy, pelvic/abdominal staging, surgical oncology, and systemic or radiation therapy.",
    overview: [
      "Colorectal cancer develops in the lining of the colon or rectum, often starting as pre-cancerous polyps.",
      "Colon and rectal cancers are staged carefully because rectal cancer frequently involves coordinated pre-operative chemoradiotherapy prior to surgery, whereas colon cancer often begins with surgical resection.",
      "Multidisciplinary GI oncology teams review imaging and pathology to plan organ-preserving or minimally invasive options where feasible.",
    ],
    commonSymptoms: [
      "Persistent change in bowel habits (diarrhoea, constipation, or narrower stools)",
      "Blood in the stool or rectal bleeding",
      "Unexplained iron-deficiency anaemia, abdominal cramping, or weight loss",
    ],
    diagnosisAndEvaluation: [
      "Colonoscopy with biopsy and histopathology (including MSI/MMR status)",
      "CT chest/abdomen/pelvis and pelvic MRI (essential for rectal cancer staging)",
      "Carcinoembryonic antigen (CEA) and baseline liver/kidney blood tests",
    ],
    treatmentPathways: {
      nonSurgical:
        "Chemotherapy, targeted biologic therapies, immunotherapy (for specific MSI-high tumours), and pelvic radiotherapy in rectal cancer.",
      surgical:
        "Laparoscopic, robotic, or open colectomy or anterior resection with lymph node removal.",
      clinicalNote:
        "Surgical and oncological sequencing depends on tumour location (colon vs. rectum) and clinical stage.",
    },
    costFactors: [
      "Laparoscopic/robotic vs. open GI surgical oncology",
      "Need for temporary stoma care or pre-operative chemoradiation",
      "Pathology/molecular profiling and chemotherapy regimens",
      "Inpatient stay and nutritional/post-op recovery support",
    ],
    faqs: [
      {
        question: "Do colon and rectal cancers follow the same treatment sequence?",
        answer:
          "Not always. Rectal cancer frequently uses radiotherapy and chemotherapy before surgery, whereas colon cancer often starts with surgery depending on stage.",
      },
    ],
    searchKeywords: ["colon cancer", "rectal cancer", "bowel cancer", "gi oncology"],
    relatedSlugs: ["cancer-surgery", "chemotherapy", "radiotherapy"],
    costBenchmarkId: "oncology-pathways",
  },
  {
    id: "blood-cancers",
    slug: "blood-cancers",
    name: "Blood Cancers",
    specialty: "Oncology and Cancer Care",
    entryKind: "Condition",
    surgicalType: "Non-surgical",
    summary:
      "Haematologic malignancies including leukaemias, lymphomas, and multiple myeloma requiring specialised haematology-oncology care.",
    overview: [
      "Blood cancers affect the production and function of blood cells in the bone marrow, lymphatic system, or plasma cells.",
      "Because these conditions are systemic rather than single solid tumours, management typically involves specialised haematology-oncology protocols rather than traditional tumour resection.",
      "Complex cases may require flow cytometry, cytogenetics, targeted systemic regimens, or bone marrow / stem cell transplantation.",
    ],
    commonSymptoms: [
      "Persistent fatigue, recurrent infections, or easy bruising and bleeding",
      "Painless swollen lymph nodes in the neck, underarms, or groin",
      "Unexplained fever, night sweats, bone pain, or weight loss",
    ],
    diagnosisAndEvaluation: [
      "Complete blood count with peripheral smear and bone marrow aspiration/biopsy",
      "Flow cytometry, cytogenetics, and molecular genetic panels",
      "PET-CT imaging (particularly for lymphoma staging)",
      "HLA typing if stem cell transplantation is being evaluated",
    ],
    treatmentPathways: {
      nonSurgical:
        "Multi-agent chemotherapy, targeted small-molecule drugs, monoclonal antibodies, immunotherapy, radiotherapy for localised lymphoma, and autologous or allogeneic stem cell transplantation.",
      surgical:
        "Surgery is generally limited to diagnostic lymph node biopsy or supportive central venous port placement.",
      clinicalNote:
        "Haematologic regimens require specialised inpatient infection control and dedicated haematology teams.",
    },
    costFactors: [
      "Advanced flow cytometry and molecular/cytogenetic diagnostics",
      "Regimen drug costs (targeted agents vs. standard chemotherapy)",
      "Isolation room / neutropenic supportive care and blood product support",
      "Whether stem cell (bone marrow) transplantation is required",
    ],
    faqs: [
      {
        question: "Are blood cancers treated with surgery?",
        answer:
          "Usually no. Blood cancers are typically treated with systemic therapies (chemotherapy, targeted drugs, immunotherapy) and sometimes radiotherapy or stem cell transplantation.",
      },
    ],
    searchKeywords: ["leukaemia", "leukemia", "lymphoma", "multiple myeloma", "haematology", "bmt"],
    relatedSlugs: ["chemotherapy", "radiotherapy"],
    costBenchmarkId: "oncology-pathways",
  },
  {
    id: "cancer-surgery",
    slug: "cancer-surgery",
    name: "Cancer Surgery",
    specialty: "Oncology and Cancer Care",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Site-specific surgical oncology procedures aiming to remove malignant tumours and assess lymph nodes with clear surgical margins.",
    overview: [
      "Surgical oncology focuses on the safe removal of solid tumours along with surrounding tissue margins and regional lymph nodes as needed.",
      "Depending on tumour site and stage, procedures may use open, laparoscopic, or robotic-assisted techniques, sometimes paired with reconstructive surgery.",
      "Hospital surgical teams collaborate with medical and radiation oncologists to coordinate pre- and post-operative therapies.",
    ],
    commonSymptoms: [
      "Evaluated after tissue biopsy and staging scans confirm a solid tumour suitable for surgical resection",
    ],
    diagnosisAndEvaluation: [
      "Biopsy pathology confirmation and multidisciplinary tumour board review",
      "Contrast CT, MRI, or PET-CT staging scans",
      "Cardiac, pulmonary, and nutritional fitness assessments for anaesthesia",
    ],
    treatmentPathways: {
      nonSurgical:
        "Neoadjuvant chemotherapy or radiation before surgery, or definitive non-surgical oncology when surgery is not indicated.",
      surgical:
        "Curative tumour resection, minimally invasive or robotic cancer surgery, sentinel node mapping, or palliative symptom-relieving procedures.",
      clinicalNote:
        "Operability and surgical approach must be determined by a qualified surgical oncologist.",
    },
    costFactors: [
      "Tumour site, anatomical complexity, and open vs. robotic/laparoscopic approach",
      "Operating theatre duration, ICU days, and reconstructive needs",
      "Frozen-section and final histopathology charges",
      "Inpatient stay, medications, and post-operative recovery duration",
    ],
    faqs: [
      {
        question: "Will chemotherapy or radiation also be needed after cancer surgery?",
        answer:
          "That depends on the final surgical pathology report (tumour size, margins, lymph node status) and tumour board recommendations.",
      },
    ],
    searchKeywords: ["surgical oncology", "tumour removal", "cancer operation", "cancer treatment"],
    relatedSlugs: ["breast-cancer", "lung-cancer", "colorectal-cancer", "chemotherapy", "radiotherapy"],
    costBenchmarkId: "oncology-pathways",
  },
  {
    id: "chemotherapy",
    slug: "chemotherapy",
    name: "Chemotherapy",
    specialty: "Oncology and Cancer Care",
    entryKind: "Procedure",
    surgicalType: "Non-surgical",
    summary:
      "Systemic anti-cancer drug therapy delivered in planned cycles to treat, shrink, or control cancer cells.",
    overview: [
      "Chemotherapy uses anti-cancer medications administered intravenously or orally to target rapidly dividing cancer cells throughout the body.",
      "It may be given before surgery (neoadjuvant), after surgery (adjuvant), alongside radiation, or as primary systemic care.",
      "Medical oncologists design cycle schedules, supportive anti-nausea/blood-count care, and monitoring protocols tailored to each patient.",
    ],
    commonSymptoms: [
      "Planned based on confirmed pathology, staging, and organ function rather than symptoms alone",
    ],
    diagnosisAndEvaluation: [
      "Histopathology and biomarker confirmation",
      "Baseline blood counts, liver and kidney function, and cardiac ECHO (for certain drugs)",
      "Evaluation for central venous access (chemo port or PICC line)",
    ],
    treatmentPathways: {
      nonSurgical:
        "Day-care or short inpatient infusion cycles, oral chemotherapy, or combinations with targeted therapy and immunotherapy.",
      surgical:
        "Minor procedure for chemo-port placement when long-term intravenous access is helpful.",
      clinicalNote:
        "Drug selection, dosing, and cycle count must be prescribed by a qualified medical oncologist.",
    },
    costFactors: [
      "Specific drug regimen (standard cytotoxics vs. targeted biologics or immunotherapy)",
      "Total number of cycles and patient body surface area dosing",
      "Day-care infusion vs. inpatient admission and supportive growth factors",
      "Lab monitoring, port insertion, and management of side effects",
    ],
    faqs: [
      {
        question: "Can chemotherapy cycles be coordinated between India and home?",
        answer:
          "Some patients receive initial evaluation and early cycles at a specialist centre and discuss shared-care protocols with local oncologists, subject to clinician agreement.",
      },
    ],
    searchKeywords: ["chemo", "systemic therapy", "infusion", "immunotherapy"],
    relatedSlugs: ["breast-cancer", "lung-cancer", "colorectal-cancer", "blood-cancers", "cancer-surgery"],
    costBenchmarkId: "oncology-pathways",
  },
  {
    id: "radiotherapy",
    slug: "radiotherapy",
    name: "Radiotherapy",
    specialty: "Oncology and Cancer Care",
    entryKind: "Procedure",
    surgicalType: "Non-surgical",
    summary:
      "Targeted high-energy radiation treatment planned with CT/MRI simulation to treat tumours while sparing healthy tissue.",
    overview: [
      "Radiotherapy uses precisely shaped beams of radiation (such as IMRT, IGRT, VMAT, or stereotactic radiotherapy) to damage cancer cell DNA.",
      "Before treatment starts, radiation oncologists and medical physicists run detailed CT simulation scans to map the exact target volume and nearby organs.",
      "Sessions are typically delivered on an outpatient basis over several days to several weeks.",
    ],
    commonSymptoms: [
      "Used as primary, post-operative (adjuvant), or symptom-relieving therapy based on tumour location and oncology plan",
    ],
    diagnosisAndEvaluation: [
      "Pathology and staging imaging review",
      "CT simulation and 3D/4D radiation planning",
      "Evaluation of prior radiation exposure to the same region",
    ],
    treatmentPathways: {
      nonSurgical:
        "External beam radiotherapy (IMRT, IGRT, VMAT), stereotactic radiosurgery / SBRT, or internal brachytherapy.",
      surgical:
        "Not a surgical procedure, though sometimes combined before or after cancer surgery.",
      clinicalNote:
        "Radiation technique, total dose, and fraction count are determined by a radiation oncologist.",
    },
    costFactors: [
      "Radiation technology (conventional 3D-CRT, IMRT/IGRT, SBRT, or proton therapy)",
      "Total number of treatment fractions (sessions)",
      "Planning/simulation complexity and concurrent chemotherapy if given",
      "Outpatient stay duration in the treatment city",
    ],
    faqs: [
      {
        question: "Does radiotherapy require staying admitted to a hospital?",
        answer:
          "Most external-beam radiotherapy sessions are delivered as short daily outpatient visits, though patients stay nearby for the duration of the schedule.",
      },
    ],
    searchKeywords: ["radiation therapy", "imrt", "igrt", "sbrt", "proton therapy"],
    relatedSlugs: ["breast-cancer", "lung-cancer", "colorectal-cancer", "cancer-surgery"],
    costBenchmarkId: "oncology-pathways",
  },

  // ==================== 4. ORGAN TRANSPLANTATION ====================
  {
    id: "kidney-transplant-evaluation",
    slug: "kidney-transplant-evaluation",
    name: "Kidney Transplant Evaluation",
    specialty: "Organ Transplantation",
    entryKind: "Evaluation",
    surgicalType: "Non-surgical",
    summary:
      "Comprehensive clinical, tissue-compatibility, and regulatory assessment for patients with advanced kidney disease and potential living donors.",
    overview: [
      "A kidney transplant evaluation determines whether a patient with end-stage renal disease is medically fit for transplantation and assesses compatibility with a prospective living donor.",
      "In India, organ transplantation for international patients is strictly governed by the Transplantation of Human Organs and Tissues Act (THOTA), requiring documented family donor relationships and government authorisation committee clearance.",
      "Early record organisation helps clarify medical workups and legal documentation expectations before travel.",
    ],
    commonSymptoms: [
      "Evaluated in patients with chronic kidney failure or on maintenance dialysis seeking transplant assessment",
    ],
    diagnosisAndEvaluation: [
      "Blood group, HLA tissue typing, and cross-match compatibility testing",
      "Cardiac evaluation (ECHO, stress test/angiogram where indicated) and infection screening",
      "Comprehensive donor health, kidney function (DTPA/CT angiogram), and psychological evaluation",
      "Strict legal verification of donor-recipient relationship under Indian transplant law",
    ],
    treatmentPathways: {
      nonSurgical:
        "Continued haemodialysis or peritoneal dialysis and medical renal management while evaluation proceeds or if transplant is contraindicated.",
      surgical:
        "Proceeding to Kidney Transplant surgery once clinical clearance and statutory authorisation are granted.",
      clinicalNote:
        "CareGo cannot approve donors or guarantee transplant eligibility; all clinical and legal approvals rest with the hospital and statutory committees.",
    },
    costFactors: [
      "Recipient and donor diagnostic/HLA cross-match workup tests",
      "ABO-compatible vs. ABO-incompatible desensitisation protocols",
      "Dialysis sessions required during evaluation",
      "Length of stay for evaluation and authorisation processing",
    ],
    faqs: [
      {
        question: "Can CareGo arrange an unrelated kidney donor?",
        answer:
          "No. Organ transplantation in India strictly prohibits commercial organ donation and requires legally verified living-related donor documentation and statutory authorisation.",
      },
    ],
    searchKeywords: ["renal transplant workup", "hla typing", "kidney donor evaluation"],
    relatedSlugs: ["kidney-transplant", "liver-transplant-evaluation"],
    costBenchmarkId: "kidney-transplant",
  },
  {
    id: "liver-transplant-evaluation",
    slug: "liver-transplant-evaluation",
    name: "Liver Transplant Evaluation",
    specialty: "Organ Transplantation",
    entryKind: "Evaluation",
    surgicalType: "Non-surgical",
    summary:
      "Multidisciplinary hepatology, surgical, and donor workup to assess liver transplant candidacy and timing.",
    overview: [
      "Liver transplant evaluation reviews liver function scores (such as MELD/Child-Pugh), underlying causes of liver failure or liver tumours, and overall heart/lung fitness.",
      "For international patients, living-donor liver transplantation requires thorough anatomical imaging of the prospective family donor's liver volume and vessels, alongside strict statutory legal documentation.",
      "Coordinated preparation ensures key scans, blood tests, and legal paperwork are organised prior to travel.",
    ],
    commonSymptoms: [
      "Evaluated in patients with decompensated cirrhosis, jaundice, ascites, hepatic encephalopathy, or selected liver tumours",
    ],
    diagnosisAndEvaluation: [
      "Triphasic CT abdomen, Doppler ultrasound, and MELD scoring",
      "Viral, autoimmune, metabolic, and AFP tumour-marker blood panels",
      "Cardiopulmonary clearance and nutritional assessment",
      "Donor liver volumetry CT, MRCP, and legal relationship verification under THOTA",
    ],
    treatmentPathways: {
      nonSurgical:
        "Medical management of portal hypertension, antiviral therapy, nutritional support, and complication control.",
      surgical:
        "Progression to living-donor Liver Transplant once medical suitability and statutory committee approvals are complete.",
      clinicalNote:
        "Transplant eligibility and donor safety are determined exclusively by the transplant hepatology and surgical team.",
    },
    costFactors: [
      "Recipient cardiac/infection/imaging workup and donor liver volumetry scans",
      "Pre-transplant ICU stabilisation or albumin/paracentesis support if needed",
      "Statutory committee documentation and coordination timelines",
    ],
    faqs: [
      {
        question: "Do both recipient and donor need evaluation?",
        answer:
          "Yes. In living-donor liver transplantation, donor safety is paramount and requires independent medical, anatomical, and legal evaluation.",
      },
    ],
    searchKeywords: ["liver failure workup", "meld score", "living donor liver evaluation"],
    relatedSlugs: ["liver-transplant", "kidney-transplant-evaluation"],
    costBenchmarkId: "liver-transplant",
  },
  {
    id: "kidney-transplant",
    slug: "kidney-transplant",
    name: "Kidney Transplant",
    specialty: "Organ Transplantation",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Surgical placement of a healthy donor kidney in a patient with end-stage renal disease, subject to strict medical and legal clearance.",
    overview: [
      "Kidney transplantation surgically places a functioning donor kidney into the lower abdomen and connects its blood vessels and ureter.",
      "Following surgery, patients require lifelong immunosuppressive medications and close monitoring of kidney function and infection risk.",
      "All international kidney transplants in India require living-related donor evaluation and mandatory statutory Authorisation Committee approval.",
    ],
    commonSymptoms: [
      "Performed for patients with end-stage kidney disease cleared through formal pre-transplant evaluation",
    ],
    diagnosisAndEvaluation: [
      "Completed HLA tissue cross-match, cardiac clearance, and donor CT renal angiogram",
      "Statutory legal clearance under Indian transplant regulations",
      "Pre-operative dialysis optimisation and infection screening",
    ],
    treatmentPathways: {
      nonSurgical:
        "Lifelong immunosuppressive therapy and post-transplant nephrologist monitoring; dialysis remains the alternative if transplant is not feasible.",
      surgical:
        "Laparoscopic or robotic donor nephrectomy combined with open or robotic-assisted recipient kidney implantation.",
      clinicalNote:
        "Only accredited transplant centres with statutory approval can perform organ transplantation.",
    },
    costFactors: [
      "Donor nephrectomy + recipient transplant surgical and ICU care",
      "ABO-compatible vs. ABO-incompatible / high-sensitisation induction drugs",
      "Immunosuppressive induction and post-op monitoring labs",
      "Extended stay in India (often several weeks) for early rejection/infection follow-up",
    ],
    faqs: [
      {
        question: "How long must a kidney transplant recipient stay near the hospital after surgery?",
        answer:
          "Transplant teams typically require several weeks of close post-operative outpatient blood monitoring before clearing international travel home.",
      },
    ],
    searchKeywords: ["renal transplant", "kidney surgery", "living donor kidney"],
    relatedSlugs: ["kidney-transplant-evaluation", "liver-transplant"],
    costBenchmarkId: "kidney-transplant",
    featuredOnHome: true,
  },
  {
    id: "liver-transplant",
    slug: "liver-transplant",
    name: "Liver Transplant",
    specialty: "Organ Transplantation",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Complex surgical replacement of a diseased liver with a healthy partial liver graft from a cleared living-related donor.",
    overview: [
      "Living-donor liver transplantation removes the diseased liver and implants a carefully measured lobe of healthy liver from an approved family donor; both donor and recipient liver segments regenerate over time.",
      "Because it is major hepatobiliary surgery, it requires dedicated liver transplant ICUs, specialised anaesthesia, and coordinated post-operative follow-up.",
      "Strict statutory donor verification and multi-week post-discharge monitoring are essential components of the care pathway.",
    ],
    commonSymptoms: [
      "Performed for advanced liver failure or selected liver cancers meeting established clinical criteria after formal evaluation",
    ],
    diagnosisAndEvaluation: [
      "Full recipient and donor hepatology, surgical, anaesthetic, and volumetric CT/MRCP workups",
      "Statutory Authorisation Committee approval prior to scheduling",
    ],
    treatmentPathways: {
      nonSurgical:
        "Ongoing hepatology medical care and post-transplant immunosuppression.",
      surgical:
        "Simultaneous donor partial hepatectomy and recipient total hepatectomy with vascular and biliary reconstruction.",
      clinicalNote:
        "Eligibility and timing are determined exclusively by the transplant surgical and hepatology board.",
    },
    costFactors: [
      "Complexity of recipient disease (MELD score, prior abdominal surgery, portal vein status)",
      "Length of liver ICU stay for both recipient and donor",
      "Blood products, specialised antibiotics/antifungals, and immunosuppressants",
      "Multi-week post-discharge outpatient monitoring stay",
    ],
    faqs: [
      {
        question: "Does a liver transplant quotation usually cover both donor and recipient?",
        answer:
          "Hospital packages vary—always check whether donor surgery, donor room stay, complications, and post-discharge lab visits are included or billed separately.",
      },
    ],
    searchKeywords: ["hepatic transplant", "living donor liver transplant", "ldlt", "cirrhosis surgery"],
    relatedSlugs: ["liver-transplant-evaluation", "kidney-transplant"],
    costBenchmarkId: "liver-transplant",
  },

  // ==================== 5. NEUROLOGY & NEUROSURGERY ====================
  {
    id: "brain-tumours",
    slug: "brain-tumours",
    name: "Brain Tumours",
    specialty: "Neurology and Neurosurgery",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Benign or malignant intracranial growths evaluated using MRI, neuro-navigation, neurosurgery, and neuro-oncology.",
    overview: [
      "Brain tumours encompass primary growths arising in brain tissues or coverings (such as meningiomas, gliomas, or pituitary adenomas) as well as secondary lesions.",
      "Management depends heavily on tumour location, size, suspected type, and proximity to areas controlling speech, vision, or movement.",
      "Neurosurgical and neuro-oncology teams use advanced MRI mapping to evaluate safe surgical or focused radiation options.",
    ],
    commonSymptoms: [
      "New or worsening headaches (especially morning headaches or with nausea)",
      "New-onset seizures, vision changes, or balance difficulties",
      "Gradual weakness, numbness, or speech/memory changes; sudden severe neurological symptoms require emergency local care",
    ],
    diagnosisAndEvaluation: [
      "Contrast brain MRI (including functional MRI or tractography when near eloquent cortex)",
      "CT scan, endocrine hormone panels (for pituitary lesions), and visual field testing",
      "Biopsy or surgical pathology for definitive histological and molecular grading",
    ],
    treatmentPathways: {
      nonSurgical:
        "Active MRI surveillance for small benign slow-growing tumours, stereotactic radiosurgery (Gamma Knife / CyberKnife), conventional radiotherapy, or systemic neuro-oncology.",
      surgical:
        "Microsurgical craniotomy with neuro-navigation, awake brain mapping, or endoscopic endonasal resection (for skull-base/pituitary lesions).",
      clinicalNote:
        "Neurosurgical risk and suitability must be assessed in person and on imaging by qualified neurosurgeons.",
    },
    costFactors: [
      "Microsurgical craniotomy vs. endoscopic skull-base approach vs. stereotactic radiosurgery",
      "Use of intra-operative MRI, neuro-navigation, or neuromonitoring",
      "Neuro-ICU duration, pathology/molecular testing, and rehabilitation",
      "Need for post-operative radiotherapy or systemic therapy",
    ],
    faqs: [
      {
        question: "Can CareGo assess whether a brain tumour is operable?",
        answer:
          "No. Only a qualified neurosurgeon reviewing complete contrast MRI scans and clinical examination findings can advise on operability.",
      },
    ],
    searchKeywords: ["glioma", "meningioma", "pituitary tumour", "neurosurgery", "craniotomy"],
    relatedSlugs: ["brain-and-spine-surgery", "selected-neurological-conditions", "radiotherapy"],
    costBenchmarkId: "brain-and-spine-surgery",
  },
  {
    id: "selected-neurological-conditions",
    slug: "selected-neurological-conditions",
    name: "Selected Neurological Conditions",
    specialty: "Neurology and Neurosurgery",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Evaluation of movement disorders, drug-resistant epilepsy, and trigeminal neuralgia for medical or functional neurosurgical care.",
    overview: [
      "Certain chronic neurological conditions—such as Parkinson's disease with medication fluctuations, refractory focal epilepsy, or trigeminal neuralgia—may require subspecialty neurology review.",
      "When standard medications lose effectiveness or cause limiting side effects, functional neurosurgery programmes assess patients for advanced targeted therapies.",
      "Careful multi-day diagnostic evaluation is necessary before any surgical device or procedure is considered.",
    ],
    commonSymptoms: [
      "Tremors, rigidity, or medication 'off' periods in movement disorders",
      "Recurrent seizures not controlled by two or more appropriate anti-seizure medications",
      "Severe brief electric-shock facial pain in trigeminal neuralgia",
    ],
    diagnosisAndEvaluation: [
      "Subspecialty neurologist examination and detailed medication response history",
      "Video-EEG telemetry (for epilepsy) and dedicated high-resolution brain MRI protocols",
      "Neuropsychological testing and functional imaging (PET/SPECT) when evaluating surgical candidacy",
    ],
    treatmentPathways: {
      nonSurgical:
        "Optimised neurology medication regimens, botulinum toxin therapy for focal dystonia, and neuro-rehabilitation.",
      surgical:
        "Deep Brain Stimulation (DBS) for selected movement disorders, epilepsy focus resection/VNS, or microvascular decompression (MVD) for trigeminal neuralgia.",
      clinicalNote:
        "Candidacy for functional neurosurgery requires strict multidisciplinary neurology and neurosurgery assessment.",
    },
    costFactors: [
      "Diagnostic workup (video-EEG, MRI, neuropsychological testing)",
      "Medical management vs. surgical decompression vs. implantable DBS pulse generator",
      "Neuro-ICU stay and device programming/follow-up needs",
    ],
    faqs: [
      {
        question: "Is Deep Brain Stimulation suitable for every patient with Parkinson's disease?",
        answer:
          "No. DBS eligibility depends on diagnosis confirmation, levodopa responsiveness, cognitive status, and MRI findings.",
      },
    ],
    searchKeywords: ["parkinsons", "dbs", "epilepsy", "trigeminal neuralgia", "movement disorder"],
    relatedSlugs: ["brain-and-spine-surgery", "brain-tumours"],
    costBenchmarkId: "brain-and-spine-surgery",
  },
  {
    id: "spinal-disorders",
    slug: "spinal-disorders",
    name: "Spinal Disorders",
    specialty: "Neurology and Neurosurgery",
    entryKind: "Condition",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Neurological assessment of spinal cord compression (myelopathy), nerve root impingement, and structural spine pathology.",
    overview: [
      "Spinal disorders affecting the spinal cord or nerve roots include cervical myelopathy, lumbar canal stenosis, disc herniation, spinal vascular lesions, and intradural tumours.",
      "Neurologists and neurosurgeons distinguish mechanical back pain from progressive neurological compression requiring targeted decompression.",
      "Early sharing of MRI scans and symptom timelines helps specialists assess urgency and appropriate evaluation steps.",
    ],
    commonSymptoms: [
      "Hand clumsiness, dropping objects, or unsteady balance (often associated with cervical cord compression)",
      "Radiating arm or leg pain, pins-and-needles, or numbness",
      "Weakness in foot or hand muscles; sudden loss of strength or sphincter control requires emergency local care",
    ],
    diagnosisAndEvaluation: [
      "MRI of the affected cervical, thoracic, or lumbar spine",
      "Dynamic X-rays / CT spine for bony anatomy",
      "Nerve conduction studies and EMG to differentiate peripheral nerve from spinal causes",
    ],
    treatmentPathways: {
      nonSurgical:
        "Structured physiotherapy, nerve-pain medications, posture rehabilitation, and targeted epidural steroid injections.",
      surgical:
        "Microscopic/endoscopic decompression, ACDF, laminoplasty, or instrumented stabilisation when spinal cord or nerve compression warrants intervention.",
      clinicalNote:
        "Surgical vs. non-surgical pathways are determined by qualified spine and neurosurgical specialists.",
    },
    costFactors: [
      "Conservative rehabilitation vs. decompression vs. instrumented fusion",
      "Number of spinal levels and implantable cages/plates/screws",
      "Intra-operative neuromonitoring and hospital stay duration",
    ],
    faqs: [
      {
        question: "What is the difference between orthopaedic spine care and neurosurgical spine care?",
        answer:
          "Both orthopaedic spine surgeons and neurosurgeons treat spinal conditions; many major centres run integrated spine teams combining both disciplines.",
      },
    ],
    searchKeywords: ["myelopathy", "spinal stenosis", "cervical disc", "nerve compression"],
    relatedSlugs: ["spine-surgery", "brain-and-spine-surgery"],
    costBenchmarkId: "spine-surgery",
  },
  {
    id: "brain-and-spine-surgery",
    slug: "brain-and-spine-surgery",
    name: "Brain and Spine Surgery",
    specialty: "Neurology and Neurosurgery",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Microsurgical, endoscopic, and image-guided neurosurgical procedures for brain and spinal conditions.",
    overview: [
      "Brain and spine neurosurgery spans delicate microsurgical procedures designed to remove lesions, relieve pressure on nerves or the spinal cord, or restore structural stability.",
      "Modern neurosurgical theatres may use neuronavigation, surgical microscopes, ultrasonic aspirators, and intra-operative neurophysiological monitoring.",
      "Careful pre-operative imaging review and post-operative neuro-rehabilitation are central to safe coordination.",
    ],
    commonSymptoms: [
      "Evaluated in patients with confirmed brain lesions, spinal cord/nerve compression, or refractory functional neurological disorders",
    ],
    diagnosisAndEvaluation: [
      "Recent contrast MRI/CT scans, neurological exam notes, and electrophysiology reports",
      "Pre-anaesthetic cardiac, coagulation, and airway fitness evaluations",
    ],
    treatmentPathways: {
      nonSurgical:
        "Stereotactic radiosurgery or medical/rehabilitative management when open neurosurgery is not indicated.",
      surgical:
        "Craniotomy, endoscopic skull-base surgery, microdiscectomy, laminectomy, spinal fusion, or functional neurosurgical implants.",
      clinicalNote:
        "Surgical plans, expected recovery, and travel clearance must be confirmed directly by the neurosurgeon.",
    },
    costFactors: [
      "Cranial vs. spinal procedure complexity and theatre hours",
      "Neuronavigation, neuromonitoring, and implantable hardware/shunts",
      "Neuro-ICU stay, ward class, and post-op physiotherapy/rehab",
    ],
    faqs: [
      {
        question: "When is it safe to fly after brain or spine surgery?",
        answer:
          "Flight clearance depends on surgical type, intracranial air resolution (after cranial surgery), wound healing, and mobility—only the treating neurosurgeon can clear air travel.",
      },
    ],
    searchKeywords: ["neurosurgery", "craniotomy", "spine surgery", "stereotactic"],
    relatedSlugs: ["brain-tumours", "spinal-disorders", "spine-surgery", "selected-neurological-conditions"],
    costBenchmarkId: "brain-and-spine-surgery",
  },

  // ==================== 6. FERTILITY AND IVF ====================
  {
    id: "infertility-evaluation",
    slug: "infertility-evaluation",
    name: "Infertility Evaluation",
    specialty: "Fertility and IVF",
    entryKind: "Evaluation",
    surgicalType: "Non-surgical",
    summary:
      "Structured reproductive hormone, ultrasound, tubal, and semen assessments for couples exploring fertility treatment.",
    overview: [
      "Infertility evaluation investigates ovulatory function, ovarian reserve, uterine cavity and fallopian tube health, and male factor parameters.",
      "Completing baseline investigations early helps fertility specialists identify reversible factors and advise whether timed medical support, IUI, IVF, or ICSI is appropriate.",
      "In India, assisted reproductive procedures are regulated under the Assisted Reproductive Technology (ART) Act, which sets eligibility, age, and documentation standards.",
    ],
    commonSymptoms: [
      "Difficulty conceiving after 12 months of regular unprotected intercourse (or 6 months if female age is 35 or older)",
      "Irregular menstrual cycles, history of endometriosis, fibroids, or recurrent pregnancy loss",
    ],
    diagnosisAndEvaluation: [
      "Female hormone testing (AMH, FSH, LH, oestradiol, TSH, prolactin)",
      "Transvaginal pelvic ultrasound (antral follicle count) and hysterosalpingography (HSG) or diagnostic hysteroscopy",
      "Semen analysis and male endocrine evaluation where indicated",
    ],
    treatmentPathways: {
      nonSurgical:
        "Ovulation induction, cycle tracking, lifestyle optimisation, and intrauterine insemination (IUI) when tubes and sperm parameters are favourable.",
      surgical:
        "Diagnostic or operative hysteroscopy/laparoscopy if fibroids, polyps, septum, or endometriosis require assessment.",
      clinicalNote:
        "Appropriate fertility evaluation and ART eligibility are determined by a qualified fertility specialist under applicable law.",
    },
    costFactors: [
      "Blood hormone panels and ultrasound monitoring visits",
      "Male factor testing and DNA fragmentation if needed",
      "Need for diagnostic hysteroscopy or laparoscopy",
    ],
    faqs: [
      {
        question: "Are there legal eligibility rules for fertility care in India?",
        answer:
          "Yes. India's Assisted Reproductive Technology (Regulation) Act sets specific age limits, marital/consent requirements, and clinic registration rules that clinics verify prior to treatment.",
      },
    ],
    searchKeywords: ["fertility check", "amh", "semen analysis", "infertility workup"],
    relatedSlugs: ["ivf", "icsi", "assisted-reproductive-treatment"],
    costBenchmarkId: "ivf",
  },
  {
    id: "ivf",
    slug: "ivf",
    name: "IVF (In Vitro Fertilisation)",
    specialty: "Fertility and IVF",
    entryKind: "Procedure",
    surgicalType: "Non-surgical",
    summary:
      "Assisted reproduction cycle involving ovarian stimulation, egg retrieval, laboratory fertilisation, and embryo transfer.",
    overview: [
      "In vitro fertilisation (IVF) stimulates the ovaries with hormonal medication to mature multiple eggs, which are collected under light sedation and fertilised with sperm in an embryology laboratory.",
      "Resulting embryos are cultured and monitored before transfer into the uterus or cryopreservation for a planned frozen embryo transfer.",
      "Patients exploring IVF abroad often review clinic protocols, regulatory eligibility under India's ART Act, and exact medication/lab inclusions.",
    ],
    commonSymptoms: [
      "Considered in tubal factor infertility, endometriosis, unexplained infertility, male factor infertility, or age-related fertility decline",
    ],
    diagnosisAndEvaluation: [
      "Baseline AMH, antral follicle count, infectious disease screening, and uterine ultrasound",
      "Semen analysis and regulatory identity/eligibility verification",
    ],
    treatmentPathways: {
      nonSurgical:
        "Controlled ovarian stimulation, ultrasound monitoring, transvaginal oocyte retrieval under sedation, laboratory fertilisation, and fresh or frozen embryo transfer.",
      surgical:
        "Not open surgery; oocyte retrieval is a short day-care needle procedure under ultrasound guidance.",
      clinicalNote:
        "Stimulation dosage, fresh vs. frozen transfer, and embryo transfer number are decided by the fertility specialist.",
    },
    costFactors: [
      "Hormonal stimulation medication doses (often billed separately from base lab fees)",
      "Whether ICSI, embryo freezing, annual storage, or PGT-A genetic testing is needed",
      "Frozen embryo transfer (FET) cycle charges and stay duration (typically 2–3 weeks per phase)",
    ],
    faqs: [
      {
        question: "Are IVF stimulation medications usually included in headline prices?",
        answer:
          "Often not. Many clinics quote a baseline laboratory/retrieval fee and charge stimulation injections, freezing, and genetic testing separately.",
      },
    ],
    searchKeywords: ["in vitro fertilisation", "fertility treatment", "test tube baby", "egg retrieval"],
    relatedSlugs: ["infertility-evaluation", "icsi", "assisted-reproductive-treatment"],
    costBenchmarkId: "ivf",
    featuredOnHome: true,
  },
  {
    id: "icsi",
    slug: "icsi",
    name: "ICSI",
    specialty: "Fertility and IVF",
    entryKind: "Procedure",
    surgicalType: "Non-surgical",
    summary:
      "Specialised embryology technique in which a single selected sperm is injected directly into a mature egg during an IVF cycle.",
    overview: [
      "Intracytoplasmic sperm injection (ICSI) is an advanced laboratory fertilisation step performed within an IVF cycle.",
      "Instead of mixing sperm and eggs together in a dish, an embryologist uses micromanipulation to inject one healthy sperm directly into each mature oocyte.",
      "It is frequently considered in cases of low sperm count, reduced motility, abnormal morphology, or prior low fertilisation in standard IVF.",
    ],
    commonSymptoms: [
      "Evaluated when semen analysis shows male factor parameters or after prior unsuccessful fertilisation",
    ],
    diagnosisAndEvaluation: [
      "Detailed semen analysis, sperm DNA fragmentation (where indicated), and male hormone/urological review",
      "Full female ovarian reserve and uterine evaluation as in standard IVF",
    ],
    treatmentPathways: {
      nonSurgical:
        "Standard IVF cycle combined with laboratory ICSI micromanipulation and embryo transfer.",
      surgical:
        "In cases of obstructive/non-obstructive azoospermia, minor sperm retrieval procedures (PESA/TESA/micro-TESE) may be evaluated by an andrologist.",
      clinicalNote:
        "Whether ICSI is medically indicated over conventional IVF is decided by the fertility and embryology team.",
    },
    costFactors: [
      "Base IVF cycle + ICSI laboratory micromanipulation fee",
      "Need for surgical sperm retrieval (TESA/micro-TESE) if applicable",
      "Stimulation medications, freezing, and FET cycles",
    ],
    faqs: [
      {
        question: "Is ICSI a separate visit from IVF?",
        answer:
          "No. ICSI takes place inside the embryology laboratory on the day of egg retrieval during an IVF cycle.",
      },
    ],
    searchKeywords: ["intracytoplasmic sperm injection", "male infertility", "ivf icsi"],
    relatedSlugs: ["ivf", "infertility-evaluation", "assisted-reproductive-treatment"],
    costBenchmarkId: "ivf",
  },
  {
    id: "assisted-reproductive-treatment",
    slug: "assisted-reproductive-treatment",
    name: "Assisted Reproductive Treatment",
    specialty: "Fertility and IVF",
    entryKind: "Condition & Procedure",
    surgicalType: "Non-surgical",
    summary:
      "Broader spectrum of fertility pathways including IUI, frozen embryo transfer, fertility preservation, and pre-implantation testing.",
    overview: [
      "Assisted reproductive treatment (ART) covers medical and laboratory pathways beyond standard IVF/ICSI, including intrauterine insemination (IUI), oocyte or embryo cryopreservation, and frozen embryo transfer (FET).",
      "Clinicians evaluate individual age, medical history, prior treatment response, and regulatory compliance before outlining suitable options.",
      "CareGo supports clear organisation of prior fertility records and transparent comparison of what cycle estimates include or exclude.",
    ],
    commonSymptoms: [
      "Explored by individuals or couples seeking fertility preservation, cycle staging, or tailored reproductive pathways",
    ],
    diagnosisAndEvaluation: [
      "Ovarian reserve, uterine receptivity, endocrine health, and infectious screening",
      "Genetic counselling where pre-implantation genetic testing (PGT) is discussed",
    ],
    treatmentPathways: {
      nonSurgical:
        "Ovulation induction with IUI, IVF/ICSI cycles, frozen embryo transfer, and fertility cryopreservation.",
      surgical:
        "Hysteroscopic polyp/septum correction if needed to optimise the uterine cavity prior to transfer.",
      clinicalNote:
        "All ART procedures must comply with India's ART Act and be prescribed by registered fertility specialists.",
    },
    costFactors: [
      "Type of ART pathway (IUI vs. IVF/ICSI vs. FET vs. preservation)",
      "Medications, genetic testing (PGT), and annual cryo-storage fees",
      "Travel staging if stimulation and frozen transfer occur across two visits",
    ],
    faqs: [
      {
        question: "How does CareGo help patients exploring ART?",
        answer:
          "CareGo helps organise prior hormone labs, scans, and cycle summaries into a structured case file so clinics can review records clearly—without giving clinical advice.",
      },
    ],
    searchKeywords: ["art", "iui", "fet", "frozen embryo transfer", "egg freezing", "fertility"],
    relatedSlugs: ["infertility-evaluation", "ivf", "icsi"],
    costBenchmarkId: "ivf",
  },

  // ==================== 7. DENTAL CARE ====================
  {
    id: "dental-implants",
    slug: "dental-implants",
    name: "Dental Implants",
    specialty: "Dental Care",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Titanium or ceramic root replacements surgically placed in the jawbone to support single crowns, bridges, or dentures.",
    overview: [
      "Dental implants replace missing tooth roots with biocompatible fixtures placed into the jawbone, providing a stable foundation for prosthetic crowns or bridges.",
      "Successful implant planning depends on jawbone volume, gum health, bite alignment, and overall systemic factors such as diabetes control or smoking.",
      "Because implants often require healing time (osseointegration) between fixture placement and final crown fitting, travel timelines should be confirmed in advance.",
    ],
    commonSymptoms: [
      "Evaluated for single or multiple missing teeth, unstable dentures, or failing teeth requiring extraction",
    ],
    diagnosisAndEvaluation: [
      "Dental CBCT (3D cone-beam CT scan) to measure jawbone height, width, and nerve/sinus proximity",
      "Oral examination, periodontal charting, and digital intraoral scan",
      "Review of medical history (diabetes, bisphosphonates, anticoagulants)",
    ],
    treatmentPathways: {
      nonSurgical:
        "Removable partial/complete dentures or tooth-supported bridges when implants are not desired or bone conditions preclude placement.",
      surgical:
        "Single or multiple implant placement, bone grafting or sinus lift if bone volume is low, followed by abutment and final zirconia/porcelain crown restoration.",
      clinicalNote:
        "Immediate-load vs. two-stage healing protocols depend on primary bone stability assessed by the implantologist.",
    },
    costFactors: [
      "Number of implants and implant manufacturer system",
      "Need for extractions, bone grafting, membranes, or sinus lift",
      "Prosthetic crown material (PFM, zirconia, titanium bar)",
      "Whether treatment takes one visit or two staged visits months apart",
    ],
    faqs: [
      {
        question: "Can dental implants always be completed in one short trip?",
        answer:
          "Not always. Conventional implants often need a healing period of several months between implant placement and final crown attachment, unless clinical criteria allow immediate loading.",
      },
    ],
    searchKeywords: ["tooth implant", "zirconia crown", "cbct", "missing teeth", "dental"],
    relatedSlugs: ["full-mouth-rehabilitation", "oral-surgery", "restorative-dentistry"],
    costBenchmarkId: "dental-implants",
  },
  {
    id: "full-mouth-rehabilitation",
    slug: "full-mouth-rehabilitation",
    name: "Full-Mouth Rehabilitation",
    specialty: "Dental Care",
    entryKind: "Condition & Procedure",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Comprehensive reconstruction of upper and lower dental arches combining implants, crowns, bridges, and bite restoration.",
    overview: [
      "Full-mouth rehabilitation addresses widespread tooth loss, severe enamel wear, advanced periodontal breakdown, or collapsed bite height across both jaws.",
      "Prosthodontists, periodontists, and oral surgeons collaborate using 3D digital planning to restore chewing function, jaw joint comfort, and speech.",
      "Patients frequently compare treatment staging (single-visit temporary prostheses vs. two-stage definitive arches) before planning travel.",
    ],
    commonSymptoms: [
      "Difficulty chewing across multiple quadrants, worn or fractured teeth, loose teeth, or ill-fitting full dentures",
    ],
    diagnosisAndEvaluation: [
      "3D CBCT jaw imaging, panoramic X-rays, and digital smile/bite analysis",
      "Periodontal health evaluation and medical fitness screening",
    ],
    treatmentPathways: {
      nonSurgical:
        "Bite-raising crowns, veneers, root canal treatments, and precision removable prostheses where natural roots remain healthy.",
      surgical:
        "Full-arch implant-supported prostheses (such as 4–6 implants per arch), extractions, and bone augmentation where indicated.",
      clinicalNote:
        "Choice between saving natural teeth and full-arch implants must be determined by a prosthodontic and surgical dental team.",
    },
    costFactors: [
      "Single arch vs. both arches and number of implants",
      "Prosthesis material (acrylic hybrid vs. milled zirconia/titanium)",
      "Extractions, grafting, sedation, and laboratory design fees",
      "Staged travel visits for provisional and final prostheses",
    ],
    faqs: [
      {
        question: "How long does full-mouth rehabilitation take?",
        answer:
          "Initial surgical and provisional phases may take 1–2 weeks, while final definitive prostheses after bone healing often require a second trip 3–6 months later.",
      },
    ],
    searchKeywords: ["all on 4", "all on 6", "full arch implants", "dental reconstruction"],
    relatedSlugs: ["dental-implants", "oral-surgery", "restorative-dentistry"],
    costBenchmarkId: "dental-implants",
  },
  {
    id: "oral-surgery",
    slug: "oral-surgery",
    name: "Oral Surgery",
    specialty: "Dental Care",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Surgical management of impacted teeth, jaw cysts, bone grafting, sinus lifts, and maxillofacial conditions.",
    overview: [
      "Oral and maxillofacial surgery covers surgical tooth extractions (including impacted wisdom teeth), jaw cyst/lesion removal, pre-prosthetic bone grafting, and corrective jaw procedures.",
      "Specialists use 3D CBCT imaging to map nerve canals, sinus cavities, and root anatomy safely prior to intervention.",
    ],
    commonSymptoms: [
      "Pain or swelling from impacted teeth, recurrent oral infections, jaw cysts, or insufficient jawbone for implants",
    ],
    diagnosisAndEvaluation: [
      "Panoramic OPG X-ray and 3D CBCT imaging",
      "Clinical oral exam and review of bleeding/healing medications",
    ],
    treatmentPathways: {
      nonSurgical:
        "Infection control with antibiotics and conservative monitoring when surgery can be avoided.",
      surgical:
        "Impacted tooth surgery, ridge augmentation, sinus elevation, cyst enucleation, or orthognathic jaw surgery.",
      clinicalNote:
        "Anaesthesia choice (local, sedation, or general) and post-op flight timing depend on surgical extent.",
    },
    costFactors: [
      "Procedure complexity (simple extraction vs. bone graft/sinus lift or jaw surgery)",
      "Local anaesthesia vs. conscious sedation or hospital general anaesthesia",
      "Bone graft biomaterials and CBCT imaging",
    ],
    faqs: [
      {
        question: "Can someone fly right after sinus lift or oral surgery?",
        answer:
          "Sinus-related oral procedures often require waiting before flying due to cabin pressure changes; your oral surgeon will advise exact timelines.",
      },
    ],
    searchKeywords: ["wisdom tooth", "bone graft", "sinus lift", "maxillofacial surgery"],
    relatedSlugs: ["dental-implants", "full-mouth-rehabilitation", "restorative-dentistry"],
    costBenchmarkId: "dental-implants",
  },
  {
    id: "restorative-dentistry",
    slug: "restorative-dentistry",
    name: "Restorative Dentistry",
    specialty: "Dental Care",
    entryKind: "Condition & Procedure",
    surgicalType: "Non-surgical",
    summary:
      "Preservation and repair of natural teeth using root canal therapy, crowns, bridges, inlays, and periodontal care.",
    overview: [
      "Restorative dentistry focuses on repairing decayed, cracked, or worn natural teeth and replacing limited missing teeth to preserve natural dentition.",
      "Common pathways include microscope-assisted endodontic (root canal) treatment, ceramic crowns, bridges, and periodontal stabilisation.",
    ],
    commonSymptoms: [
      "Tooth sensitivity to hot/cold, pain on biting, fractured fillings, or cracked crowns",
    ],
    diagnosisAndEvaluation: [
      "Digital periapical X-rays, vitality testing, and bite/periodontal assessment",
    ],
    treatmentPathways: {
      nonSurgical:
        "Composite restorations, root canal therapy, post-and-core buildup, and ceramic crowns or bridges.",
      surgical:
        "Crown lengthening or apicoectomy only when conservative endodontics cannot resolve root pathology.",
      clinicalNote:
        "Teeth must be free of active root or gum infection before definitive crowns are cemented.",
    },
    costFactors: [
      "Number of teeth treated and root canal complexity",
      "Crown/bridge ceramic material (lithium disilicate, zirconia, PFM)",
      "CAD/CAM digital lab turnaround time",
    ],
    faqs: [
      {
        question: "How many days are typically needed for dental crowns?",
        answer:
          "Digital crown fabrication typically takes several days depending on lab scheduling and whether root canal treatment is needed first.",
      },
    ],
    searchKeywords: ["root canal", "crowns", "bridges", "veneers", "endodontics"],
    relatedSlugs: ["dental-implants", "full-mouth-rehabilitation", "oral-surgery"],
    costBenchmarkId: "dental-implants",
  },

  // ==================== 8. COSMETIC & RECONSTRUCTIVE ====================
  {
    id: "reconstructive-surgery",
    slug: "reconstructive-surgery",
    name: "Reconstructive Surgery",
    specialty: "Cosmetic and Reconstructive Surgery",
    entryKind: "Procedure",
    surgicalType: "Surgical",
    summary:
      "Plastic and microsurgical reconstruction to restore form and function following trauma, cancer surgery, or congenital differences.",
    overview: [
      "Reconstructive surgery addresses structural defects caused by trauma, tumour resection (such as breast or head-and-neck reconstruction), chronic wounds, or congenital conditions.",
      "Plastic and reconstructive surgeons use skin grafts, local flaps, or microvascular free-flap tissue transfers to restore tissue coverage and mobility.",
      "Realistic functional goals, staged procedures, and wound-healing timelines are carefully reviewed before travel.",
    ],
    commonSymptoms: [
      "Evaluated for tissue defects, functional restriction from scars, post-mastectomy reconstruction, or facial/limb trauma sequelae",
    ],
    diagnosisAndEvaluation: [
      "Clinical photographs, CT/MRI vascular mapping (for free flaps), and prior operative summaries",
      "Nutritional, vascular, and smoking/diabetes risk assessment for wound healing",
    ],
    treatmentPathways: {
      nonSurgical:
        "Scar therapy, compression garments, silicone sheeting, and physiotherapy for milder functional limits.",
      surgical:
        "Skin grafting, tissue expanders, local tissue flaps, or microvascular free-flap reconstruction.",
      clinicalNote:
        "Reconstructive outcomes depend on tissue quality, blood supply, and staging determined by a qualified plastic surgeon.",
    },
    costFactors: [
      "Complexity (simple graft/scar revision vs. microvascular free-flap reconstruction)",
      "Operating theatre hours, ICU monitoring, and staged procedures",
      "Implant/expander prostheses where applicable and wound-healing stay duration",
    ],
    faqs: [
      {
        question: "Do reconstructive surgeries sometimes require more than one stage?",
        answer:
          "Yes. Complex reconstructions—such as tissue expansion or multi-step scar release—may be staged months apart to protect blood supply and healing.",
      },
    ],
    searchKeywords: ["plastic surgery", "free flap", "breast reconstruction", "trauma reconstruction"],
    relatedSlugs: ["burn-reconstruction", "cosmetic-procedures", "breast-cancer"],
    costBenchmarkId: "reconstructive-surgery",
  },
  {
    id: "cosmetic-procedures",
    slug: "cosmetic-procedures",
    name: "Cosmetic Procedures",
    specialty: "Cosmetic and Reconstructive Surgery",
    entryKind: "Procedure",
    surgicalType: "Surgical & Non-surgical",
    summary:
      "Elective aesthetic surgical and non-surgical procedures evaluated by board-certified plastic surgeons with realistic recovery planning.",
    overview: [
      "Elective cosmetic procedures encompass body contouring, facial aesthetic surgery, rhinoplasty, and breast aesthetic surgery.",
      "Safe aesthetic care relies on thorough medical screening, realistic expectation setting, and clear discussion of scarring, risks, and post-operative recovery before flying.",
      "CareGo presents neutral information without promotional promises or guaranteed cosmetic results.",
    ],
    commonSymptoms: [
      "Elective evaluation for patients seeking aesthetic proportion changes or contour correction after weight loss or pregnancy",
    ],
    diagnosisAndEvaluation: [
      "In-person plastic surgeon consultation, medical fitness labs, and clinical photography",
      "Screening for bleeding risk, nicotine use, and realistic goal alignment",
    ],
    treatmentPathways: {
      nonSurgical:
        "Non-surgical skin, laser, or injectable treatments where clinically appropriate.",
      surgical:
        "Rhinoplasty, blepharoplasty, abdominoplasty, liposuction, or aesthetic breast procedures.",
      clinicalNote:
        "Suitability, anaesthesia safety, and safe travel intervals must be confirmed directly by a qualified plastic surgeon.",
    },
    costFactors: [
      "Procedure type and combined vs. single-area surgery",
      "Accredited hospital vs. surgical centre fees and general anaesthesia",
      "Compression garments, inpatient stay, and minimum post-op recovery stay before flying",
    ],
    faqs: [
      {
        question: "Why is post-operative recovery time important before flying after cosmetic surgery?",
        answer:
          "Swelling, wound monitoring, drain removal, and DVT (blood clot) prevention require staying near the clinic until the surgeon clears travel.",
      },
    ],
    searchKeywords: ["aesthetic surgery", "rhinoplasty", "abdominoplasty", "liposuction", "plastic surgery"],
    relatedSlugs: ["reconstructive-surgery", "burn-reconstruction"],
    costBenchmarkId: "reconstructive-surgery",
  },
  {
    id: "burn-reconstruction",
    slug: "burn-reconstruction",
    name: "Burn Reconstruction",
    specialty: "Cosmetic and Reconstructive Surgery",
    entryKind: "Condition & Procedure",
    surgicalType: "Surgical",
    summary:
      "Surgical release of burn scar contractures, skin grafting, and functional rehabilitation to improve joint movement and comfort.",
    overview: [
      "Healed severe burns can leave tight scar bands (contractures) across the neck, hands, elbows, shoulders, or face that restrict movement and daily function.",
      "Burn reconstruction focuses primarily on releasing tight contractures, restoring range of motion, and improving skin pliability through grafts, flaps, or tissue expanders.",
      "Post-surgical splinting and physiotherapy are critical parts of long-term functional recovery.",
    ],
    commonSymptoms: [
      "Tight scar bands pulling across joints, limited neck/arm/hand movement, or painful hypertrophic scarring",
    ],
    diagnosisAndEvaluation: [
      "Plastic surgery range-of-motion exam, scar maturity assessment, and clinical photos",
      "Evaluation of available healthy donor skin sites and rehabilitation needs",
    ],
    treatmentPathways: {
      nonSurgical:
        "Custom pressure garments, silicone therapy, scar massage, steroid injections, and laser scar modulation.",
      surgical:
        "Contracture release with Z-plasty, split/full-thickness skin grafts, dermal substitutes, tissue expanders, or flap coverage.",
      clinicalNote:
        "Surgery is typically timed once scars mature and paired with structured occupational/physiotherapy.",
    },
    costFactors: [
      "Number and anatomical regions of contractures addressed",
      "Use of dermal regeneration templates, tissue expanders, or microvascular flaps",
      "Inpatient wound care, splinting, and physiotherapy duration",
    ],
    faqs: [
      {
        question: "Is physiotherapy needed after burn contracture release?",
        answer:
          "Yes. Splinting and guided stretching are usually essential after surgical release to maintain restored joint movement while tissues heal.",
      },
    ],
    searchKeywords: ["burn scars", "contracture release", "skin graft", "scar revision"],
    relatedSlugs: ["reconstructive-surgery", "cosmetic-procedures"],
    costBenchmarkId: "reconstructive-surgery",
  },
];

export const legacyTreatmentSlugRedirects: Record<string, string> = {
  "cancer-treatment": "cancer-surgery",
};

export function resolveTreatmentBySlug(slug?: string): TreatmentItem {
  const normalized = (slug && legacyTreatmentSlugRedirects[slug]) || slug;
  return treatments.find((t) => t.slug === normalized) || treatments[0];
}
