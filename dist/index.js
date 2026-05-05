import express, {} from "express";
import multer from "multer";
import { createWorker } from "tesseract.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import morgan from "morgan";
const app = express();
const port = 3000;
// __dirname fix for ES modules
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// ensure uploads directory exists
const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}
// multer storage config
const storage = multer.diskStorage({
    destination: function (_req, _file, cb) {
        cb(null, uploadDir);
    },
    filename: function (_req, file, cb) {
        cb(null, file.fieldname + "-" + Date.now() + path.extname(file.originalname));
    },
});
const upload = multer({ storage });
// OCR function
async function ocr(imagePath) {
    try {
        const worker = await createWorker("eng");
        const ret = await worker.recognize(imagePath);
        await worker.terminate();
        console.log("OCR Result:", ret.data.text);
        return parseTransaction(ret.data.text);
    }
    catch (error) {
        console.error("OCR error:", error);
        return { error: "OCR failed" };
    }
}
// parsing logic
function parseTransaction(text) {
    const normalizedText = text.replace(/\n/g, " ");
    const amountMatch = normalizedText.match(/ETB ([\d,]+\.\d{2}) debited from/);
    const recipientMatch = normalizedText.match(/debited from ([\s\S]*?) for/);
    const transactionIdMatch = normalizedText.match(/transaction ID: (\w+)/);
    if (amountMatch && recipientMatch && transactionIdMatch) {
        const receiverMatch = normalizedText.match(/for ([\s\S]*?) on/);
        const dateMatch = normalizedText.match(/on (\d{2}-\w{3}-\d{4})/);
        const totalAmountMatch = normalizedText.match(/Total Amount Debited ETB ([\d,]+\.\d{2})/);
        const commissionMatch = normalizedText.match(/commission of ETB ([\d,]+\.\d{2})/);
        const vatMatch = normalizedText.match(/VAT of ETB([\d,]+\.\d{2})/);
        const disasterFundMatch = normalizedText.match(/Disaster Fund of ETB([\d,]+\.\d{2})/);
        return {
            amount: amountMatch[1]
                ? parseFloat(amountMatch[1].replace(/,/g, ""))
                : null,
            recipient: recipientMatch[1]?.trim() ?? null,
            receiver: receiverMatch?.[1]?.trim() ?? null,
            transactionId: transactionIdMatch[1] ?? null,
            date: dateMatch?.[1] ?? null,
            totalAmount: totalAmountMatch?.[1]
                ? parseFloat(totalAmountMatch[1].replace(/,/g, ""))
                : null,
            commission: commissionMatch?.[1]
                ? parseFloat(commissionMatch[1].replace(/,/g, ""))
                : null,
            vat: vatMatch?.[1] ? parseFloat(vatMatch[1].replace(/,/g, "")) : null,
            disasterFund: disasterFundMatch?.[1]
                ? parseFloat(disasterFundMatch[1].replace(/,/g, ""))
                : null,
        };
    }
    // fallback simpler format
    const simpleDateMatch = normalizedText.match(/© (\w+ \d{1,2},\d{4})/);
    const simpleTransactionIdMatch = normalizedText.match(/Transaction ID (\w+)/);
    const simpleAmountMatch = normalizedText.match(/Amount ([\d,]+\.\d{2}) Br/);
    return {
        amount: simpleAmountMatch?.[1]
            ? parseFloat(simpleAmountMatch[1].replace(/,/g, ""))
            : null,
        recipient: null,
        receiver: null,
        transactionId: simpleTransactionIdMatch?.[1] ?? null,
        date: simpleDateMatch?.[1]
            ? new Date(simpleDateMatch[1])
                .toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
            })
                .replace(/ /g, "-")
            : null,
        totalAmount: null,
        commission: null,
        vat: null,
        disasterFund: null,
    };
}
const uploadSingle = upload.single("image");
// route
const verifyHandler = async (req, res) => {
    const multerReq = req;
    if (!multerReq.file) {
        return res.status(400).json({ error: "No image uploaded" });
    }
    const result = await ocr(multerReq.file.path);
    return res.json(result);
};
app.post("/verify", uploadSingle, verifyHandler);
// middleware
app.use(morgan("combined"));
// start server
app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});
//# sourceMappingURL=index.js.map