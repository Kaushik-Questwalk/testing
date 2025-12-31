const mongoose = require("mongoose");

const mediaSchema = new mongoose.Schema({
  name: String,
  type: String,
  path: String,
  thumbnail: String,
  created_at: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Media", mediaSchema);
