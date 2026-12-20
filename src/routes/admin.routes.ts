import { Router } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { db } from "../lib/mongodb.js";
import { verifyToken, verifyAdmin } from "../middleware/auth.js";
const router = Router();
router.use(verifyToken, verifyAdmin);
router.use((_req,res,next)=>{res.set("Cache-Control","no-store");next();});
const collections = {users:"users",services:"services",bookings:"bookings",transactions:"payments"} as const;
for (const section of Object.keys(collections) as (keyof typeof collections)[]) {
  router.get(`/${section}`, async (_req,res)=>{
    const rows = await db.collection(collections[section]).find({}, {projection: section === "users" ? {name:1,email:1,role:1,image:1,createdAt:1} : {}}).sort(section === "transactions" ? {paidAt:-1} : {createdAt:-1}).toArray();
    res.json({success:true,items:rows.map(({_id,...row})=>({...row,id:_id.toString()}))});
  });
}
router.patch("/users/:id/role",async(req,res)=>{
  const parsed=z.object({role:z.enum(["customer","technician","admin"])}).safeParse(req.body);
  if(!ObjectId.isValid(req.params.id)||!parsed.success){res.status(400).json({message:"Invalid user or role."});return;}
  if(req.params.id===res.locals.auth.id){res.status(403).json({message:"You cannot change your own role."});return;}
  const result=await db.collection("users").updateOne({_id:new ObjectId(req.params.id)},{$set:{role:parsed.data.role,updatedAt:new Date()}});
  if(!result.matchedCount){res.status(404).json({message:"User not found."});return;}
  res.json({success:true});
});
router.patch("/services/:id/approval",async(req,res)=>{
  const parsed=z.object({approvalStatus:z.enum(["approved","rejected"])}).safeParse(req.body);
  if(!ObjectId.isValid(req.params.id)||!parsed.success){res.status(400).json({message:"Invalid service or status."});return;}
  const result=await db.collection("services").updateOne({_id:new ObjectId(req.params.id),approvalStatus:"pending"},{$set:{approvalStatus:parsed.data.approvalStatus,updatedAt:new Date()}});
  if(!result.matchedCount){res.status(409).json({message:"Service is no longer pending or does not exist."});return;}
  res.json({success:true});
});
router.use((_err:unknown,_req:import("express").Request,res:import("express").Response,_next:import("express").NextFunction)=>{res.status(500).json({message:"Unable to complete admin request."});});
export default router;
