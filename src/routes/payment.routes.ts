import express, { Router } from "express";
import Stripe from "stripe";
import { ObjectId } from "mongodb";
import { db, mongoClient } from "../lib/mongodb.js";
import { env } from "../config/env.js";
import { verifyToken, verifyCustomer } from "../middleware/auth.js";
const router = Router();
const bookings = db.collection("bookings");
const payments = db.collection("payments");
function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key?.startsWith("sk_test_")) throw new Error("Stripe test key required");
  return new Stripe(key);
}
async function settle(s: Stripe.Checkout.Session) {
  const id = s.metadata?.bookingId;
  if (s.livemode || s.payment_status !== "paid" || s.mode !== "payment" || !id || !ObjectId.isValid(id) || typeof s.payment_intent !== "string") throw new Error("Invalid payment");
  await mongoClient.withSession(async session => session.withTransaction(async () => {
    const b = await bookings.findOne({_id:new ObjectId(id)}, {session});
    if (!b || b.status !== "completed" || b.customerEmail !== s.metadata?.customerEmail || s.currency !== "usd" || s.amount_total !== Math.round(b.finalAmount * 100) || b.stripeSessionId !== s.id) throw new Error("Payment mismatch");
    const existing = await payments.findOne({bookingId:id},{session});
    if (existing) { if(existing.stripeSessionId !== s.id) throw new Error("Duplicate payment"); return; }
    if(b.paymentStatus !== "unpaid") throw new Error("Already paid");
    await payments.insertOne({bookingId:id, serviceTitle:b.serviceTitle, customerName:b.customerName, customerEmail:b.customerEmail, technicianName:b.technicianName, technicianEmail:b.technicianEmail, amount:b.finalAmount, currency:"usd", transactionId:s.payment_intent, stripeSessionId:s.id, paymentStatus:"paid", paidAt:new Date()},{session});
    await bookings.updateOne({_id:b._id},{$set:{paymentStatus:"paid",updatedAt:new Date()}},{session});
  }));
}
export const webhook = Router();
webhook.post("/", express.raw({type:"application/json"}), async(req,res)=>{
  const secret=process.env.STRIPE_WEBHOOK_SECRET; const signature=req.get("stripe-signature");
  if(!secret || !signature) {res.sendStatus(400);return;}
  let event: Stripe.Event;
  try {event=stripeClient().webhooks.constructEvent(req.body,signature,secret);} catch {res.sendStatus(400);return;}
  try {if(event.type==="checkout.session.completed" || event.type==="checkout.session.async_payment_succeeded") {const s=event.data.object;if(s.payment_status==="paid") await settle(s);} res.json({received:true});} catch {res.sendStatus(500);}
});
router.use(verifyToken,verifyCustomer);
router.use((_req,res,next)=>{res.setHeader("Cache-Control","no-store");next();});
router.post("/create-checkout-session",async(req,res)=>{
  const id=req.body?.bookingId;
  if(typeof id!=="string" || !ObjectId.isValid(id)){res.status(400).json({message:"Invalid booking ID."});return;}
  const b=await bookings.findOne({_id:new ObjectId(id),customerEmail:res.locals.auth.email,status:"completed",paymentStatus:"unpaid"});
  if(!b){res.status(409).json({message:"Booking is not eligible for payment."});return;}
  const cents=Math.round(b.finalAmount*100);
  if(!Number.isSafeInteger(cents)||cents<50){res.status(400).json({message:"Stripe requires at least $0.50."});return;}
  const stripe=stripeClient();
  let attempt=Number(b.checkoutAttempt||0);
  if(b.stripeSessionId){
    const old=await stripe.checkout.sessions.retrieve(b.stripeSessionId);
    if(old.payment_status==="paid"){await settle(old);res.status(409).json({message:"Payment already received. Refresh bookings."});return;}
    if(old.status==="open" && old.url){res.json({url:old.url});return;}
    if(old.status!=="expired"){res.status(409).json({message:"Payment is processing."});return;}
    attempt++;
  }
  const base=env.CLIENT_URL.replace(/\/+$/,"");
  const s=await stripe.checkout.sessions.create({mode:"payment",payment_method_types:["card"],customer_email:b.customerEmail,metadata:{bookingId:b._id.toHexString(),customerEmail:b.customerEmail},line_items:[{quantity:1,price_data:{currency:"usd",unit_amount:cents,product_data:{name:b.serviceTitle}}}],success_url:`${base}/payment/success?session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${base}/payment/cancel`},{idempotencyKey:`fixmate-${b._id.toHexString()}-${attempt}`});
  const updated=await bookings.updateOne({_id:b._id,paymentStatus:"unpaid",stripeSessionId:b.stripeSessionId??{$exists:false}},{$set:{stripeSessionId:s.id,checkoutAttempt:attempt}});
  if(!updated.matchedCount){const current=await bookings.findOne({_id:b._id});if(current?.stripeSessionId!==s.id || current.paymentStatus!=="unpaid"){res.status(409).json({message:"Refresh booking and retry."});return;}}
  res.json({url:s.url});
});
router.post("/verify",async(req,res)=>{
  const id=req.body?.sessionId;
  if(typeof id!=="string" || !id.startsWith("cs_test_")){res.status(400).json({message:"Invalid checkout session."});return;}
  const s=await stripeClient().checkout.sessions.retrieve(id);
  if(s.metadata?.customerEmail!==res.locals.auth.email){res.sendStatus(403);return;}
  if(s.payment_status!=="paid"){res.status(409).json({message:"Payment not confirmed yet."});return;}
  await settle(s);res.json({success:true});
});
router.get("/my",async(_req,res)=>{const items=await payments.find({customerEmail:res.locals.auth.email}).sort({paidAt:-1}).toArray();res.json({items:items.map(({_id,...p})=>({...p,id:_id.toHexString()}))});});
router.use((_err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{const e = _err as {name?:string; code?:string; type?:string; param?:string}; console.error("[PAYMENT ERROR]", {name:e.name, code:e.code, type:e.type, param:e.param}); res.status(500).json({message:"Payment operation failed. Please retry or contact support."});});
export default router;
