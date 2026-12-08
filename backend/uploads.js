const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const multer = require("multer");
const { HttpError } = require("./errors");

const projectRoot = path.resolve(__dirname, "..");
const imageTypes = new Set(["image/jpeg", "image/png"]);
const documentTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

function createUpload(types, maxFileBytes) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxFileBytes, files: 1 },
    fileFilter(_req, file, callback) {
      if (!types.has(file.mimetype)) {
        return callback(new HttpError(415, "Choose a supported file type."));
      }
      callback(null, true);
    }
  });
}

const itemPhotoUpload = createUpload(imageTypes, 25 * 1024 * 1024);
const registrationFormUpload = createUpload(documentTypes, 10 * 1024 * 1024);
const schoolIdUpload = createUpload(documentTypes, 10 * 1024 * 1024);

function verifyFileSignature(file) {
  const buffer = file.buffer;
  if (file.mimetype === "image/png") {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
  }
  if (file.mimetype === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (file.mimetype === "application/pdf") {
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  }
  return false;
}

function extensionFor(file) {
  return {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "application/pdf": ".pdf"
  }[file.mimetype];
}

async function saveItemPhoto(file) {
  if (!file) return null;
  if (!verifyFileSignature(file)) throw new HttpError(415, "The image file contents do not match its type.");
  const directory = path.join(projectRoot, "assets", "uploads", "items");
  await fs.mkdir(directory, { recursive: true });
  const filename = `${crypto.randomUUID()}${extensionFor(file)}`;
  await fs.writeFile(path.join(directory, filename), file.buffer, { flag: "wx" });
  return `/assets/uploads/items/${filename}`;
}

async function saveVerificationDocument(file, emptyMessage) {
  if (!file) throw new HttpError(400, emptyMessage);
  if (!verifyFileSignature(file)) throw new HttpError(415, "The document file contents do not match its type.");
  const directory = path.join(__dirname, "storage", "verification");
  await fs.mkdir(directory, { recursive: true });
  const filename = `${crypto.randomUUID()}${extensionFor(file)}`;
  const storagePath = path.join(directory, filename);
  await fs.writeFile(storagePath, file.buffer, { flag: "wx" });
  return { storagePath, filename };
}

async function saveRegistrationForm(file) {
  return saveVerificationDocument(file, "Select a registration form to upload.");
}

async function saveSchoolId(file) {
  return saveVerificationDocument(file, "Select an RTU school ID to upload.");
}

module.exports = {
  itemPhotoUpload,
  registrationFormUpload,
  schoolIdUpload,
  saveItemPhoto,
  saveRegistrationForm,
  saveSchoolId
};
