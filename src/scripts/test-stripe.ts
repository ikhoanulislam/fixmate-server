import "dotenv/config";
import Stripe from "stripe";

async function main() {
  const key = process.env.STRIPE_SECRET_KEY;

  if (!key?.startsWith("sk_test_")) {
    throw new Error("Stripe test key missing.");
  }

  const stripe = new Stripe(key);
  const balance = await stripe.balance.retrieve();

  if (balance.livemode) {
    throw new Error("Test mode required.");
  }

  console.log("PASS: Stripe API connected");
  console.log("PASS: Stripe test mode active");
}

main().catch(error => {
  console.error("Stripe verification failed:", error.message);
  process.exitCode = 1;
});
