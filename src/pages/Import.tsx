import { useState, useCallback, useRef } from "react";
import { Upload, FileSpreadsheet, CheckCircle2, AlertCircle, X, ChevronDown, Loader2, Info, BookOpen, Users } from "lucide-react";
import * as XLSX from "xlsx";
import { supabase } from "@/lib/supabase";
import { useBatches } from "@/hooks/useBatches";
import { useInstituteContext } from "@/context/InstituteContext";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

interface ParsedRow {
  [key: string]: string;
}

interface MappedStudent {
  name: string;
  phone?: string;
  email?: string;
  batch_name?: string;
  parent_name?: string;
  parent_phone?: string;
  row: number;
  error?: string;
}

interface ImportResult {
  total: number;
  inserted: number;
  skipped: number;
  parentsCreated: number;
  parentsLinked: number;
  errors: string[];
}

const COLUMN_OPTIONS = [
  { value: "name", label: "Name *" },
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "batch_name", label: "Batch Name" },
  { value: "parent_name", label: "Parent Name" },
  { value: "parent_phone", label: "Parent Phone" },
  { value: "__skip", label: "— Skip —" },
];

function guessMapping(headers: string[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const h of headers) {
    const lower = h.toLowerCase().trim();
    if (/^name|student.?name|full.?name/.test(lower)) mapping[h] = "name";
    else if (/^phone|mobile|contact|ph\.?$/.test(lower)) mapping[h] = "phone";
    else if (/^email/.test(lower)) mapping[h] = "email";
    else if (/^batch|class|group/.test(lower)) mapping[h] = "batch_name";
    else if (/parent.?name|father.?name|mother.?name|guardian.?name/.test(lower)) mapping[h] = "parent_name";
    else if (/parent.?phone|parent.?mobile|father.?phone|mother.?phone|guardian.?phone/.test(lower)) mapping[h] = "parent_phone";
    else mapping[h] = "__skip";
  }
  return mapping;
}

export default function Import() {
  const { instituteId } = useInstituteContext();
  const { batches } = useBatches();
  const [step, setStep] = useState<"upload" | "map" | "preview" | "done">("upload");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<ParsedRow[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<MappedStudent[]>([]);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [defaultBatch, setDefaultBatch] = useState("__none");
  const fileRef = useRef<HTMLInputElement>(null);

  const parseFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const json: ParsedRow[] = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        if (json.length === 0) { toast.error("The file appears to be empty"); return; }
        const hdrs = Object.keys(json[0]);
        setHeaders(hdrs);
        setRawRows(json);
        setMapping(guessMapping(hdrs));
        setFileName(file.name);
        setStep("map");
      } catch {
        toast.error("Failed to parse file. Make sure it's a valid CSV or Excel file.");
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) parseFile(file);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) parseFile(file);
  };

  const buildPreview = () => {
    const nameCol = Object.entries(mapping).find(([, v]) => v === "name")?.[0];
    if (!nameCol) { toast.error("Please map a column to Name"); return; }

    const phoneCol = Object.entries(mapping).find(([, v]) => v === "phone")?.[0];
    const emailCol = Object.entries(mapping).find(([, v]) => v === "email")?.[0];
    const batchCol = Object.entries(mapping).find(([, v]) => v === "batch_name")?.[0];
    const parentNameCol = Object.entries(mapping).find(([, v]) => v === "parent_name")?.[0];
    const parentPhoneCol = Object.entries(mapping).find(([, v]) => v === "parent_phone")?.[0];

    const mapped: MappedStudent[] = rawRows.map((row, i) => {
      const name = String(row[nameCol] ?? "").trim();
      const phone = phoneCol ? String(row[phoneCol] ?? "").replace(/\D/g, "").slice(0, 10) : undefined;
      const email = emailCol ? String(row[emailCol] ?? "").trim() : undefined;
      const batch_name = batchCol ? String(row[batchCol] ?? "").trim() : undefined;
      const parent_name = parentNameCol ? String(row[parentNameCol] ?? "").trim() : undefined;
      const parent_phone = parentPhoneCol ? String(row[parentPhoneCol] ?? "").replace(/\D/g, "").slice(0, 10) : undefined;

      const errors: string[] = [];
      if (!name) errors.push("Name is required");
      if (phone && phone.length > 0 && phone.length !== 10) errors.push("Phone must be 10 digits");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("Invalid email");

      const resolvedPhone =
        phone && phone.length === 10
          ? phone
          : parent_phone && parent_phone.length === 10
            ? parent_phone
            : undefined;

      return {
        name,
        phone: resolvedPhone,
        email: email || undefined,
        batch_name: batch_name || undefined,
        parent_name: parent_name || undefined,
        parent_phone: parent_phone && parent_phone.length === 10 ? parent_phone : undefined,
        row: i + 2,
        error: errors.length > 0 ? errors.join("; ") : undefined,
      };
    });

    setPreview(mapped);
    setStep("preview");
  };

  const handleImport = async () => {
    setImporting(true);
    const errors: string[] = [];
    let inserted = 0;
    let skipped = 0;
    let parentsCreated = 0;
    let parentsLinked = 0;

    const batchLookup: Record<string, string> = {};
    for (const b of batches) batchLookup[b.name.toLowerCase().trim()] = b.id;

    const resolvedDefaultBatch = defaultBatch !== "__none" ? defaultBatch : null;
    const validRows = preview.filter((r) => r.name && !r.error);

    for (const row of validRows) {
      let batch_id: string | null = null;
      if (row.batch_name) {
        batch_id = batchLookup[row.batch_name.toLowerCase().trim()] ?? null;
        if (!batch_id && resolvedDefaultBatch) batch_id = resolvedDefaultBatch;
      } else if (resolvedDefaultBatch) {
        batch_id = resolvedDefaultBatch;
      }

      // Insert student first
      const { data: studentData, error: studentError } = await supabase
        .from("students")
        .insert({
          name: row.name,
          phone: row.phone || null,
          email: row.email || null,
          batch_id,
          fee_plan: "monthly",
          enrolled_at: new Date().toISOString().split("T")[0],
          is_active: true,
          institute_id: instituteId,
        })
        .select("id")
        .single();

      if (studentError) {
        if (studentError.code === "23505") {
          skipped++;
        } else {
          errors.push(`Row ${row.row}: ${studentError.message}`);
        }
        continue;
      }

      inserted++;

      // Handle parent linking if parent_name is present
      if (row.parent_name && studentData?.id) {
        try {
          // Check if a parent with same name already exists in this institute
          const { data: existingParent } = await supabase
            .from("parents")
            .select("id")
            .eq("institute_id", instituteId)
            .ilike("name", row.parent_name)
            .maybeSingle();

          let parentId: string | null = null;

          if (existingParent) {
            parentId = existingParent.id;
          } else {
            // Create new parent
            const { data: newParent, error: parentError } = await supabase
              .from("parents")
              .insert({
                name: row.parent_name,
                phone: row.parent_phone || "0000000000",
                institute_id: instituteId,
                whatsapp_opt_in: false,
              })
              .select("id")
              .single();

            if (parentError) {
              errors.push(`Row ${row.row} (parent): ${parentError.message}`);
            } else if (newParent) {
              parentId = newParent.id;
              parentsCreated++;
            }
          }

          if (parentId) {
            // Link student to parent
            const { error: linkError } = await supabase
              .from("students")
              .update({ parent_id: parentId })
              .eq("id", studentData.id);

            if (linkError) {
              errors.push(`Row ${row.row} (parent link): ${linkError.message}`);
            } else {
              parentsLinked++;
            }
          }
        } catch (e) {
          errors.push(`Row ${row.row} (parent): ${e instanceof Error ? e.message : "Unknown error"}`);
        }
      }
    }

    setResult({ total: validRows.length, inserted, skipped, parentsCreated, parentsLinked, errors });
    setImporting(false);
    setStep("done");
    if (inserted > 0) toast.success(`${inserted} student${inserted !== 1 ? "s" : ""} imported!`);
    if (parentsCreated > 0) toast.success(`${parentsCreated} parent${parentsCreated !== 1 ? "s" : ""} created and linked!`);
  };

  const reset = () => {
    setStep("upload");
    setFileName("");
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setPreview([]);
    setResult(null);
    setDefaultBatch("__none");
    if (fileRef.current) fileRef.current.value = "";
  };

  const selectedBatchName = batches.find((b) => b.id === defaultBatch)?.name;
  const validCount = preview.filter((r) => r.name && !r.error).length;
  const errorCount = preview.filter((r) => r.error || !r.name).length;
  const parentCount = preview.filter((r) => r.name && !r.error && r.parent_name).length;

  const hasParentColumn = Object.values(mapping).includes("parent_name");

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Import Students</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Bulk upload from Excel or CSV — auto-detects columns</p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 text-xs font-medium">
        {(["upload", "map", "preview", "done"] as const).map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-colors
              ${step === s ? "bg-primary text-primary-foreground" :
                (["upload", "map", "preview", "done"].indexOf(step) > i) ? "bg-green-500 text-white" : "bg-muted text-muted-foreground"}`}>
              {(["upload", "map", "preview", "done"].indexOf(step) > i) ? "✓" : i + 1}
            </div>
            <span className={step === s ? "text-foreground" : "text-muted-foreground"}>
              {s === "upload" ? "Upload" : s === "map" ? "Map Columns" : s === "preview" ? "Preview" : "Done"}
            </span>
            {i < 3 && <ChevronDown className="w-3 h-3 text-muted-foreground rotate-[-90deg]" />}
          </div>
        ))}
      </div>

      {/* Step 1: Upload */}
      {step === "upload" && (
        <div className="space-y-4">
          <div className="rounded-xl border-2 border-primary/30 bg-primary/5 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <BookOpen className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Which batch are these students in?</p>
                <p className="text-xs text-muted-foreground">All imported students will be added to this batch</p>
              </div>
            </div>
            <Select value={defaultBatch} onValueChange={setDefaultBatch}>
              <SelectTrigger className="bg-background border-primary/30 font-medium">
                <SelectValue placeholder="Select a batch…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">No batch / decide later</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}{b.subject ? ` — ${b.subject}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {batches.length === 0 && (
              <p className="text-xs text-amber-700 bg-amber-50 rounded-md px-3 py-2 border border-amber-200">
                No batches yet — <a href="/batches" className="underline font-medium">create one first</a>, or import without a batch and assign later.
              </p>
            )}
          </div>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-10 flex flex-col items-center justify-center gap-4 cursor-pointer transition-all
              ${dragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/30"}`}
          >
            <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Upload className="w-7 h-7 text-primary" />
            </div>
            <div className="text-center">
              <p className="font-semibold text-foreground">Drop your file here or click to browse</p>
              <p className="text-sm text-muted-foreground mt-1">Supports Excel (.xlsx, .xls) and CSV files</p>
              {selectedBatchName && (
                <p className="text-xs text-primary font-medium mt-2 bg-primary/10 px-3 py-1 rounded-full inline-block">
                  Will be added to: {selectedBatchName}
                </p>
              )}
            </div>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileChange} />
          </div>

          <div className="rounded-lg border border-border bg-muted/30 p-4 flex gap-3">
            <Info className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
            <div className="text-sm text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">Expected columns (any order):</p>
              <p><strong>Name</strong> (required) · Phone · Email · Batch Name</p>
              <p className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                <span><strong>Parent Name</strong> · Parent Phone — if present, parents are auto-created and linked to the student.</span>
              </p>
              <p>Column names are auto-detected — you can fix them in the next step.</p>
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Map columns */}
      {step === "map" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border">
            <FileSpreadsheet className="w-5 h-5 text-primary flex-shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground truncate">{fileName}</p>
              <p className="text-xs text-muted-foreground">{rawRows.length} rows detected</p>
            </div>
            {selectedBatchName && (
              <span className="text-xs bg-primary/10 text-primary font-medium px-2 py-1 rounded-full flex-shrink-0">
                Batch: {selectedBatchName}
              </span>
            )}
          </div>

          <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-muted/30">
              <p className="text-sm font-semibold">Map columns to student fields</p>
              <p className="text-xs text-muted-foreground mt-0.5">At least <strong>Name</strong> must be mapped. Map <strong>Parent Name</strong> to auto-create parent records.</p>
            </div>
            <div className="divide-y divide-border">
              {headers.map((h) => (
                <div key={h} className="flex items-center justify-between px-4 py-3 gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{h}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      e.g. {String(rawRows[0]?.[h] ?? "").slice(0, 40) || "—"}
                    </p>
                  </div>
                  <Select value={mapping[h] ?? "__skip"} onValueChange={(v) => setMapping((m) => ({ ...m, [h]: v }))}>
                    <SelectTrigger className="w-44 flex-shrink-0">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COLUMN_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-medium text-foreground">Default batch</p>
            <Select value={defaultBatch} onValueChange={setDefaultBatch}>
              <SelectTrigger className="w-full sm:w-64">
                <SelectValue placeholder="No default batch" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none">No default batch</SelectItem>
                {batches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">If the file has a Batch Name column, that takes priority; this is a fallback.</p>
          </div>

          <div className="flex gap-3">
            <Button variant="outline" onClick={reset}>Back</Button>
            <Button onClick={buildPreview}>Preview Import</Button>
          </div>
        </div>
      )}

      {/* Step 3: Preview */}
      {step === "preview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-border bg-green-50 p-3 text-center">
              <p className="text-2xl font-bold text-green-700">{validCount}</p>
              <p className="text-xs text-green-600 font-medium">Ready to import</p>
            </div>
            <div className="rounded-lg border border-border bg-red-50 p-3 text-center">
              <p className="text-2xl font-bold text-red-700">{errorCount}</p>
              <p className="text-xs text-red-600 font-medium">Rows with issues</p>
            </div>
            <div className="rounded-lg border border-border bg-muted p-3 text-center">
              <p className="text-2xl font-bold text-foreground">{preview.length}</p>
              <p className="text-xs text-muted-foreground font-medium">Total rows</p>
            </div>
          </div>

          {hasParentColumn && parentCount > 0 && (
            <div className="flex items-center gap-2 text-sm bg-blue-50 border border-blue-200 rounded-lg px-4 py-2.5">
              <Users className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <span className="text-blue-800"><strong>{parentCount}</strong> student{parentCount !== 1 ? "s" : ""} have a parent name — parents will be auto-created and linked.</span>
            </div>
          )}

          {selectedBatchName && (
            <div className="flex items-center gap-2 text-sm bg-primary/5 border border-primary/20 rounded-lg px-4 py-2.5">
              <BookOpen className="w-4 h-4 text-primary flex-shrink-0" />
              <span>All students will be added to <strong>{selectedBatchName}</strong></span>
            </div>
          )}

          <div className="rounded-xl border border-card-border bg-card shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[500px]">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="text-left px-3 py-2.5 font-semibold text-muted-foreground">#</th>
                    <th className="text-left px-3 py-2.5 font-semibold text-muted-foreground">Name</th>
                    <th className="text-left px-3 py-2.5 font-semibold text-muted-foreground hidden sm:table-cell">Phone</th>
                    <th className="text-left px-3 py-2.5 font-semibold text-muted-foreground">Batch</th>
                    {hasParentColumn && <th className="text-left px-3 py-2.5 font-semibold text-muted-foreground">Parent</th>}
                    <th className="text-left px-3 py-2.5 font-semibold text-muted-foreground">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.map((r, i) => (
                    <tr key={i} className={r.error || !r.name ? "bg-red-50/50" : "hover:bg-muted/20"}>
                      <td className="px-3 py-2 text-muted-foreground">{r.row}</td>
                      <td className="px-3 py-2 font-medium text-foreground">{r.name || <span className="text-muted-foreground italic">empty</span>}</td>
                      <td className="px-3 py-2 text-muted-foreground hidden sm:table-cell">{r.phone || "—"}</td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {r.batch_name
                          ? batches.find((b) => b.name.toLowerCase() === r.batch_name?.toLowerCase())
                            ? <span className="text-green-700">{r.batch_name}</span>
                            : <span className="text-amber-600">{r.batch_name} (not found)</span>
                          : selectedBatchName
                            ? <span className="text-primary">{selectedBatchName}</span>
                            : "—"
                        }
                      </td>
                      {hasParentColumn && (
                        <td className="px-3 py-2 text-muted-foreground">
                          {r.parent_name
                            ? <span className="text-blue-700 font-medium">{r.parent_name}</span>
                            : "—"
                          }
                        </td>
                      )}
                      <td className="px-3 py-2">
                        {r.error || !r.name ? (
                          <span className="text-red-600 font-medium flex items-center gap-1">
                            <AlertCircle className="w-3 h-3 flex-shrink-0" />
                            {r.error || "Name required"}
                          </span>
                        ) : (
                          <span className="text-green-600 font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> OK
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {validCount === 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              No valid rows to import. Please fix the errors and try again.
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setStep("map")}>Back</Button>
            <Button onClick={handleImport} disabled={validCount === 0 || importing}>
              {importing ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Importing...</> : `Import ${validCount} Student${validCount !== 1 ? "s" : ""}${selectedBatchName ? ` → ${selectedBatchName}` : ""}`}
            </Button>
          </div>
        </div>
      )}

      {/* Step 4: Done */}
      {step === "done" && result && (
        <div className="space-y-4">
          <div className="rounded-xl border border-green-200 bg-green-50 p-6 flex flex-col items-center gap-3 text-center">
            <CheckCircle2 className="w-12 h-12 text-green-500" />
            <div>
              <p className="text-xl font-bold text-green-800">Import Complete</p>
              <p className="text-sm text-green-700 mt-1">
                {result.inserted} imported · {result.skipped} skipped (duplicates) · {result.errors.length} failed
              </p>
              {result.parentsCreated > 0 && (
                <p className="text-sm text-blue-700 mt-1">
                  {result.parentsCreated} parent{result.parentsCreated !== 1 ? "s" : ""} created · {result.parentsLinked} linked to students
                </p>
              )}
              {selectedBatchName && result.inserted > 0 && (
                <p className="text-xs text-green-600 mt-1">Added to batch: <strong>{selectedBatchName}</strong></p>
              )}
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-semibold text-red-800 mb-2">Errors ({result.errors.length})</p>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {result.errors.map((e, i) => (
                  <p key={i} className="text-xs text-red-700 flex items-start gap-1.5">
                    <X className="w-3 h-3 flex-shrink-0 mt-0.5" /> {e}
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <Button onClick={reset}>Import Another File</Button>
            <Button variant="outline" onClick={() => window.location.href = "/students"}>View Students</Button>
            {result.parentsCreated > 0 && (
              <Button variant="outline" onClick={() => window.location.href = "/parents"}>View Parents</Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
