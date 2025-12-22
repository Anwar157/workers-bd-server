// ================= SERVER SETUP =================
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const { MongoClient, ServerApiVersion } = require("mongodb");
require("dotenv").config();

const app = express();
const port = process.env.PORT || 3000;

// ================= MIDDLEWARE =================
app.use(cors());
app.use(express.json());

// ================= MONGODB CONNECTION =================
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.g6i8ta9.mongodb.net/?appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

let usersCollection;
let jobsCollection;

async function connectDB() {
  try {
    await client.connect();
    const db = client.db("workersDB");
    usersCollection = db.collection("users");
    jobsCollection = db.collection("jobs");
    console.log("✅ MongoDB Connected");
  } catch (err) {
    console.error("❌ MongoDB Connection Error:", err);
    process.exit(1);
  }
}
connectDB();

// ================= HELPERS =================
// Generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    { uid: user.uid, role: user.role || "" }, // include role to reduce DB queries
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

// Verify JWT token middleware
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).send({ message: "Unauthorized" });
  }

  const token = authHeader.split(" ")[1];
  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) return res.status(403).send({ message: "Forbidden" });
    req.user = decoded; // uid + role
    next();
  });
};

// Verify admin middleware
const verifyAdmin = (req, res, next) => {
  if (req.user.role !== "admin") {
    return res.status(403).send({ message: "Admin access only" });
  }
  next();
};

// ================= ROOT =================
app.get("/", (req, res) => {
  res.send("🚀 Workers Server Running");
});

// ================= JWT ROUTE =================
app.post("/jwt", async (req, res) => {
  try {
    const user = req.body; // { uid }
    if (!user?.uid) return res.status(400).send({ message: "Invalid user" });

    // fetch user from DB to get role
    const dbUser = await usersCollection.findOne({ uid: user.uid });
    if (!dbUser) return res.status(404).send({ message: "User not found" });

    const token = generateToken(dbUser);
    res.send({ token });
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// ================= USERS =================
// Create user
app.post("/users", async (req, res) => {
  try {
    const { uid, name, email, photoURL } = req.body;
    if (!uid || !email) return res.status(400).send({ message: "Invalid user data" });

    const exists = await usersCollection.findOne({ uid });
    if (exists) return res.send({ message: "User already exists" });

    const newUser = {
      uid,
      name: name || "",
      email,
      photoURL: photoURL || "",
      phone: "",
      dateOfBirth: "",
      division: "",
      district: "",
      thana: "",
      village: "",
      postCode: "",
      role: "", // worker | client | both | admin
      profileCompleted: false,
      createdAt: new Date(),
    };

    const result = await usersCollection.insertOne(newUser);
    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// Get current user profile
app.get("/users/:uid", verifyToken, async (req, res) => {
  try {
     console.log("TOKEN UID:", req.user.uid);
    console.log("PARAM UID:", req.params.uid);
    console.log("ROLE:", req.user.role);

    if (req.user.uid !== req.params.uid && req.user.role !== "admin") {
      return res.status(403).send({ message: "Forbidden" });
    }
    const user = await usersCollection.findOne({ uid: req.params.uid });
    res.send(user);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// Update user profile (basic info)
app.patch("/users/:uid", verifyToken, async (req, res) => {
  try {
    if (req.user.uid !== req.params.uid && req.user.role !== "admin") {
      return res.status(403).send({ message: "Forbidden" });
    }

    const allowedFields = [
      "name",
      "phone",
      "dateOfBirth",
      "division",
      "district",
      "thana",
      "village",
      "postCode",
      "photoURL",
    ];

    const updateData = {};
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) updateData[field] = req.body[field];
    });

    const result = await usersCollection.updateOne(
      { uid: req.params.uid },
      { $set: { ...updateData, profileCompleted: true, updatedAt: new Date() } }
    );

    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// Update worker profile (category, skills, etc.)
app.patch("/users/profile/:uid", verifyToken, async (req, res) => {
  try {
    if (req.user.uid !== req.params.uid && req.user.role !== "admin") {
      return res.status(403).send({ message: "Forbidden" });
    }

    const { category, skills, experience, rate, availability } = req.body;
    const result = await usersCollection.updateOne(
      { uid: req.params.uid },
      {
        $set: {
          category,
          skills,
          experience,
          rate,
          availability,
          profileCompleted: true,
          updatedAt: new Date(),
        },
      }
    );

    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// Update user role (only admin)
app.patch("/users/role/:uid", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    if (!["worker", "client", "both", "admin"].includes(role)) {
      return res.status(400).send({ message: "Invalid role" });
    }

    const result = await usersCollection.updateOne(
      { uid: req.params.uid },
      { $set: { role } }
    );

    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// Get all workers (public)
app.get("/workers", async (req, res) => {
  try {
    const workers = await usersCollection
      .find({ role: { $in: ["worker", "both"] }, profileCompleted: true })
      .toArray();
    res.send(workers);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// ================= JOBS =================
// Add new job
app.post("/jobs", verifyToken, async (req, res) => {
  try {
    const job = req.body;
    if (!job.title || !job.clientId) return res.status(400).send({ message: "Invalid job data" });

    const newJob = { ...job, status: "open", createdAt: new Date() };
    const result = await jobsCollection.insertOne(newJob);
    res.send(result);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// Get all open jobs
app.get("/jobs", async (req, res) => {
  try {
    const jobs = await jobsCollection.find({ status: "open" }).sort({ createdAt: -1 }).toArray();
    res.send(jobs);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// ================= ADMIN ONLY =================
app.get("/admin/users", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const users = await usersCollection.find().toArray();
    res.send(users);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: err.message });
  }
});

// ================= SERVER START =================
app.listen(port, () => {
  console.log(`🔥 Server running on port ${port}`);
});
