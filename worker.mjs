const timezone = process.env.APP_TIMEZONE?.trim() || "Asia/Kolkata";

console.log(
  `report worker idle (timezone ${timezone}). Monthly drafts start in a later increment.`,
);

setInterval(() => {
  console.log(`report worker idle ${new Date().toISOString()}`);
}, 60 * 60 * 1000);
