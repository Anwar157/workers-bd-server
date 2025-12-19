const express = require("express");
const cors = require("cors");
const { MongoClient, ServerApiVersion } = require("mongodb");
require("dotenv").config();

const port = process.env.PORT || 3000;
const app = express();


//  MIDDLEWARE 
app.use(cors());
app.use(express.json());

//  MONGODB 
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.g6i8ta9.mongodb.net/?appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

let usersCollection;

async function run() {
  try {
    await client.connect();
    const db = client.db("workersDB");
    usersCollection = db.collection("users");
    jobsCollection = db.collection("jobs");
    console.log(" MongoDB Connected");
  } catch (error) {
    console.error(" MongoDB Error:", error);
  }
}
run();

//  ROOT 
app.get("/", (req, res) => {
  res.send(" Workers Server Running");
});


// Save user after Firebase registration
app.post("/users", async (req, res) => {
  try {
    const { uid, name, email, photoURL } = req.body;

    if (!uid || !email) {
      return res.status(400).send({ message: "Invalid user data" });
    }

    const exists = await usersCollection.findOne({ uid });
    if (exists) {
      return res.send({ message: "User already exists" });
    }

    const newUser = {
      uid,
      name: name || "",
      email,
      photoURL: photoURL || "",

      // profile info
      phone: "",
      dateOfBirth: "",
      division: "",
      district: "",
      thana: "",
      village: "",
      postCode: "",

      // role system
      role: "", // worker | client | both
      profileCompleted: false,

      createdAt: new Date(),
    };

    const result = await usersCollection.insertOne(newUser);
    res.send(result);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

// Worker Profile Update
app.patch("/users/profile/:uid", async (req, res) => {
  try {
    const {
      category,
      skills,
      experience,
      rate,
      availability,
    } = req.body;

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
  } catch (error) {
    console.error("Worker Profile Error:", error);
    res.status(500).send({ error: error.message });
  }
});


// 🔹 Get single user by UID
app.get("/users/:uid", async (req, res) => {
  try {
    const user = await usersCollection.findOne({ uid: req.params.uid });
    res.send(user);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});


//  profile update (NO file, NO email
app.patch("/users/:uid", async (req, res) => {
try {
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
if (req.body[field] !== undefined) {
updateData[field] = req.body[field];
}
});


const result = await usersCollection.updateOne(
{ uid: req.params.uid },
{
$set: {
...updateData,
profileCompleted: true,
updatedAt: new Date(),
},
}
);


res.send(result);
} catch (error) {
console.error("Profile Update Error:", error);
res.status(500).send({ error: error.message });
}
});

// 🔹 Update user role (SelectRole page)
app.patch("/users/role/:uid", async (req, res) => {
  try {
    const { role } = req.body;

    if (!["worker", "client", "both"].includes(role)) {
      return res.status(400).send({ message: "Invalid role" });
    }

    const result = await usersCollection.updateOne(
      { uid: req.params.uid },
      { $set: { role } }
    );

    res.send(result);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

// 🔹 Public: Get all workers
app.get("/workers", async (req, res) => {
  try {
    const workers = await usersCollection
      .find({
        role: { $in: ["worker", "both"] },
        profileCompleted: true,
      })
      .toArray();

    res.send(workers);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});

//  POST a new job
app.post("/jobs", async (req, res) => {
  try {
    const job = req.body;

    if (!job.title || !job.clientId) {
      return res.status(400).send({ message: "Invalid job data" });
    }

    const newJob = {
      ...job,
      status: "open", // open | assigned | completed
      createdAt: new Date(),
    };

    const result = await jobsCollection.insertOne(newJob);
    res.send(result);
  } catch (error) {
    console.error("Job Post Error:", error);
    res.status(500).send({ error: error.message });
  }
});

// GET all available jobs
app.get("/jobs", async (req, res) => {
  try {
    const jobs = await jobsCollection
      .find({ status: "open" })
      .sort({ createdAt: -1 })
      .toArray();

    res.send(jobs);
  } catch (error) {
    res.status(500).send({ error: error.message });
  }
});


// ================= SERVER =================
app.listen(port, () => {
  console.log(`🚀 Server running on port ${port}`);
});
