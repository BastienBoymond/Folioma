import { Router } from "express";
import multer from "multer";
import { parsePortfolioPdfText } from "@folioma/bank-sync";
import { requireAuth } from "../middleware/auth.middleware.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf" || file.originalname.endsWith(".pdf")) {
      cb(null, true);
    } else {
      cb(new Error("Seuls les fichiers PDF sont acceptés"));
    }
  },
});

export const bankImportRoutes = Router();

// POST /api/bank-import/parse-pdf
// Accepts a multipart PDF file, extracts text with pdf-parse, returns ImportedHolding[].
// Uses dynamic import to avoid ESM/CJS compatibility issues with pdf-parse.
bankImportRoutes.post(
  "/parse-pdf",
  requireAuth,
  upload.single("file"),
  async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "Fichier PDF manquant" });
        return;
      }

      // Use lib path to avoid pdf-parse v1.x running its test suite on import
      const pdfParse = (await import("pdf-parse/lib/pdf-parse.js")).default;
      const data = await pdfParse(req.file.buffer);
      const lines = data.text.split(/\r?\n/);
      console.log("[bank-import] Total lines:", lines.length);
      console.log("[bank-import] Has 'ISIN :':", /ISIN\s*:/.test(data.text));
      const titreLines = lines.filter(l => /titre\(s\)/i.test(l));
      console.log("[bank-import] Titre lines:", titreLines);
      const isinLines = lines.filter(l => /ISIN\s*:\s*[A-Z]{2}[A-Z0-9]{10}/.test(l));
      console.log("[bank-import] ISIN lines:", isinLines);
      const holdings = parsePortfolioPdfText(data.text);
      console.log("[bank-import] Holdings found:", holdings.length);

      res.json({ holdings });
    } catch (err) {
      next(err);
    }
  }
);
