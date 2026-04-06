/* eslint-disable @typescript-eslint/no-explicit-any */
import { elasticSearchClient } from "../client"
import { LolModel } from "../../models/offers/lol"
import { ValorantModel } from "../../models/offers/valorant"
import { ensureListingsIndex } from "./ensureIndex"
import UserModel from "../../models/user"

//yorum satırları offer içinde var, ilk onu yazdım

// tek userı ESye kaydetmek için , worker user.ts içinde kullanılıyor create ve edit kısmında
export async function indexJustOneUser(doc: any) {
  try {
    const {_id:id, ...docWithNo_id} = doc  
    await elasticSearchClient.index({
      index: "users",
      id:id.toString(),
      document: {
        ...docWithNo_id,
      },
    })
  } catch (error) {
    console.error(error)
  }
  
}

//BULK INDEX USERS  KISMI
export async function getUserDocs() {
  try {
    const docs = await UserModel.find()
      .select('+email')
      .lean()

  return docs    // tek mongo model var, obu yüzden fferda olan flat(1) burda yok 
  } catch (error) {
    console.error(error)
  }
}

function setUserIndexBody(docs:any) {
  try {
    const body = docs.flatMap((doc:any)=>{ 
      const {_id:id, ...docWithNo_id} = doc
      return(
        [{ index: { _index: "users", _id: id.toString() } },
        {...docWithNo_id,  //document içinde ES id kabul etmediği için çıkardım
        }]
      )
    })

    return body
  } catch (error) {
    console.error(error)
  }
}


export async function indexUsers() {
  try {
    const docs = await getUserDocs()
    const body =  setUserIndexBody(docs)

    await ensureListingsIndex()

    let result 

    const chunk = 1000

    for (let i = 0; i < body.length; i += chunk) {
      const slicedBody = body.slice(i, i + chunk)

      result = await elasticSearchClient.bulk({ body: slicedBody }) // bulk fonksiyonu için parametre adı "body" olmak zorundaymış, o yüzden body: slicedBody yaptım
    
    }

    if(result?.errors){
      const failed:any = []

      result.items.forEach((item)=>{
        
        const op = item.index || item.create || item.update

        if(op?.error){
          failed.push({
            id: op._id,
            error: op.error,
            status: op.status
          })
        }
      })

      console.log('users indexed to ES with min 1 error(s)')
      }
      else if(result){
        console.log('users 100% successfully indexed to ES')
        
      }

      return  {count: result?.items.length || '?'}
  } catch (error) {
    console.error(error)
  }
  

}