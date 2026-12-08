export const icons = {
  Heading: "H₁",
  Subheading: "H₂",
  Text: "¶",
  Image: "▧",
  Button: "▰",
  Columns: "▥",
  Table: "▦",
  Subform: "⊞",
  Spacer: "↕",
  Divider: "―",
  HTML: "‹›",
};
export const fonts = [
  "Arial",
  "Georgia",
  "Verdana",
  "Tahoma",
  "Trebuchet MS",
  "Times New Roman",
  "Courier New",
];
export const layouts = {
  "Two equal": [50, 50],
  "Three equal": [34, 33, 33],
  "Four equal": [25, 25, 25, 25],
  "Narrow left": [33, 67],
  "Narrow right": [67, 33],
};
export const sample = {
  Contacts: {
    "First Name": "Avery",
    "Last Name": "Shah",
    Email: "avery@example.com",
  },
  Leads: { "First Name": "Avery", "Last Name": "Shah", Company: "Northline" },
  Accounts: { "Account Name": "Northline" },
  Deals: { "Deal Name": "Spring launch", Amount: "4,800" },
  User: { "First Name": "Ved", Signature: "Ved Anshu" },
  Organization: { Name: "Weboapp Discovery", Logo: "" },
  Items: [
    { Description: "Implementation", Quantity: "1", Amount: "2,400" },
    { Description: "Training", Quantity: "2", Amount: "600" },
  ],
};
export const uid = () => crypto.randomUUID();
export function cell(type = "Text") {
  return {
    type,
    html: "Write your message here.",
    src: "",
    alt: "",
    href: "",
    width: 100,
  };
}
export function block(type) {
  return {
    id: uid(),
    type,
    align: "left",
    color: "#242e28",
    bg: "",
    font: "",
    size: { Heading: 44, Subheading: 25 }[type] || 16,
    pad: 16,
    inset: 32,
    height: 24,
    html:
      {
        Heading: "Your headline",
        Subheading: "Your subheading",
        HTML: "<p>Your HTML here</p>",
      }[type] || "Write your message here.",
    src: "",
    alt: "",
    href: type === "Button" ? "https://example.com" : "",
    width: 100,
    label: "Read more",
    button: "#274b3f",
    ink: "#ffffff",
    radius: 6,
    layout: "Two equal",
    cells: [cell(), cell()],
    grid: [
      ["Description", "Amount"],
      ["Service", "0.00"],
    ],
    head: true,
    headColor: "#e4ecdf",
    rowColor: "#ffffff",
    border: "#c9d3cb",
    line: 1,
    subform: "Items",
    keys: ["Description", "Quantity", "Amount"],
    colWidths: [],
  };
}
export function template(kind = "Studio letter") {
  const doc = {
    version: 1,
    id: uid(),
    name: kind,
    folder: "Editorial",
    module: "Contacts",
    subject: "A note from our studio",
    preheader: "Inside this edition of the studio letter",
    outer: "#e6eae3",
    inner: "#fffdf7",
    font: "Arial",
    width: 640,
    blocks: [],
    record: structuredClone(sample),
    attachments: [],
    favorite: false,
    status: "Draft",
    updated: Date.now(),
  };
  if (kind === "Blank template") {
    doc.folder = "General";
    doc.subject = "";
    doc.preheader = "";
    return doc;
  }
  const issue = kind === "Studio letter",
    welcome = kind === "Welcome email";
  doc.subject = issue
    ? doc.subject
    : welcome
      ? "Welcome aboard, ${Contacts.First Name}"
      : "Your project update";
  const add = (type, props) =>
    doc.blocks.push(Object.assign(block(type), props));
  add("Text", {
    html: issue
      ? "FIELDNOTES &nbsp; / &nbsp; STUDIO JOURNAL"
      : welcome
        ? "WEB O APP &nbsp; / &nbsp; WELCOME"
        : "PROJECT DESK &nbsp; / &nbsp; UPDATE",
    size: 12,
    color: "#d7ebbd",
    bg: "#243f35",
    pad: 23,
  });
  add("Heading", {
    html: issue
      ? "The Studio<br><i>Letter.</i>"
      : welcome
        ? "Welcome<br><i>aboard.</i>"
        : "Project<br><i>briefing.</i>",
    font: "Georgia",
    size: 64,
    color: "#f4f2dc",
    bg: "#243f35",
    pad: 15,
  });
  add("Text", {
    html: issue
      ? "VOLUME 01 &nbsp; • &nbsp; FROM THE EDITORS"
      : "A NOTE FROM YOUR TEAM",
    size: 11,
    color: "#d7ebbd",
    bg: "#243f35",
    pad: 21,
  });
  add("Subheading", {
    html: "Hello, ${Contacts.First Name}.",
    font: "Georgia",
    size: 30,
    pad: 18,
  });
  add("Text", {
    html: issue
      ? "A look inside the studio. Here are the ideas, projects, and small discoveries we wanted to share with you this month."
      : welcome
        ? "We’re glad you’re here. Explore the guide below to get started with your team."
        : "Here is the latest progress on your project and the work planned for the weeks ahead.",
    pad: 7,
  });
  add("Button", {
    label: issue
      ? "Read the journal →"
      : welcome
        ? "Open the guide →"
        : "View project →",
    pad: 20,
  });
  return doc;
}
export function fieldNames(doc) {
  return [doc.module, "User", "Organization"].flatMap((m) =>
    Object.keys(doc.record[m] || {}).map((k) => m + "." + k),
  );
}
export const token = (k) => "$" + "{" + k + "}";
export const isSubform = (b) => b.type === "Subform";
