// Executed by the mongo image only when the data directory is empty.
const telemetry = db.getSiblingDB("saas_api_telemetry");
const password = process.env.MONGO_APP_PASSWORD;
if (!password || !/^[a-f0-9]{32,}$/i.test(password))
  throw Error("Invalid telemetry password");
telemetry.createUser({
  user: "saas_telemetry",
  pwd: password,
  roles: [{ role: "readWrite", db: "saas_api_telemetry" }],
});
