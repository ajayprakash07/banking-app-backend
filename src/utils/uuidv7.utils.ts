import { uuidv7 } from "uuidv7";
import type { Request,Response } from "express";

export function generateUUIDv7(): string {
  const id = uuidv7();
  console.log("--> UUID-v7 Generated:", id);
  return id;
}


export function UUIDGeneratorAPI(req: Request, res: Response){
    const id: string =  generateUUIDv7();

    if(!id){
        console.log("UUID-v7 Could not be Generated");
        return res.status(400).json({error : "Something Went Wrong"});
    }

    return res.status(200).json({uuid : id});
}


