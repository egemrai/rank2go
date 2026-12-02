import { Category } from "../models/category"
import { Service } from "../models/service"
import { User } from "../models/user"
import { OfferSmall } from "../models/offerSmall"
import { SoldOffer, SoldOfferEditRatingForm, PublicReview } from "../models/SoldOffer"
import { SoldOfferForm } from "../models/SoldOffer"


async function fetchData(input: RequestInfo, init?: RequestInit) {
    const response = await fetch(input, init)
    if(response.ok){
        return response
    }
    else{
        let errorMessage = "Request failed"
        try {  
              const errorBody= await response.json()
              errorMessage= errorBody.error || errorMessage 
        } catch{
            // ignore json parse error
        }
        throw new Error(errorMessage)
    } 
}

export async function fetchCategories(): Promise<Category[]> {
    const response =  await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/category`,{method: "GET",credentials:"include"})
  
    return response.json()
  }
  
  export async function fetchServices(categoryName:string): Promise<Service[]> {
      const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/category/` + categoryName+ "?testGameName=LOL",
          {method: "GET",credentials:"include"})
  
      return response.json()
  }

  
  //userProfile'dan service'e tıklayınca, belli kişinin ürünleri görünmesi için username ekledim, username varsa 1 kişi, yoksa normal seçilen nosqlTableName ürünleri görüncek
  export async function fetchOffers(categoryAndServiceName:string, filter: string, sort:string, username?: string): Promise<[]>{
    const nosqlTableName = categoryAndServiceName
    let response
    if(username){
      response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/categoryName/serviceName/?nosqlTableName=` + nosqlTableName + `Model&filter=`+ filter+ `&sort=` +sort + `&username=`+username,
      {method: "GET",credentials:"include"})
    }else{
      response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/categoryName/serviceName/?nosqlTableName=` + nosqlTableName + `Model&filter=`+ filter+ `&sort=` +sort,
      {method: "GET",credentials:"include"})
    }
      return response.json()
  }

  export async function fetchOffersForManageOffers(): Promise<[]>{
  
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/getOffersForManageOffers/`,
      {method: "GET",credentials:"include"})

      return response.json()
  }

  export async function fetchOffersForUserProfile(username:string): Promise<OfferSmall[]>{
  
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/getOffersForUserProfile/?username=` + encodeURIComponent(username),
      {method: "GET",credentials:"include"})

      return response.json()
  }

  
  export async function fetchOffer(serviceName: string, _id: string): Promise<OfferSmall>{

    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/getOffer/?nosqlTableName=` + serviceName + "Model&_id="+ _id,
      {method: "GET",credentials:"include"})

      return response.json()
  }

  export async function createSoldOffer(credentials:any) {
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/createSoldOffer`,{
      method:"POST",
      headers:{
        "Content-Type": "application/json",
      },credentials:"include",
      body: JSON.stringify(credentials)
    })

    return response.json()
  }

  export async function fetchSoldOffers():Promise<SoldOffer[]> {
    const fetchedSoldOffers = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/fetchSoldOffers`,{credentials: "include"}) //default method falan yazmayınca GET çalışıyor sanırım denicem

    return fetchedSoldOffers.json()
  }
  

  export async function fetchBoughtOffers():Promise<SoldOffer[]> {
    const fetchedBoughtOffers = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/fetchBoughtOffers`,{credentials: "include"}) //default method falan yazmayınca GET çalışıyor sanırım denicem

    return fetchedBoughtOffers.json()
  }
  
  export async function fetchSoldOfferWithId(_id:string):Promise<SoldOffer> {
    const fetchedSoldOffers = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/fetchSoldOfferWithId/?_id=`+_id,{credentials: "include"}) //default method falan yazmayınca GET çalışıyor sanırım denicem

    return fetchedSoldOffers.json()
  }
  //UserProfilePage rating için fetch edilen soldOfferlar
  export async function fetchBoughtOffersWithId(userId:string):Promise<PublicReview[]> {
    const fetchedBoughtOffers = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/fetchBoughtOffersWithId/?userId=`+userId,{credentials: "include"}) //default method falan yazmayınca GET çalışıyor sanırım denicem

    return fetchedBoughtOffers.json()
  }
  
  export async function fetchSoldOffersWithId(userId:string):Promise<PublicReview[]> {
    const fetchedSoldOffers = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/fetchSoldOffersWithId/?userId=`+userId,{credentials: "include"}) //default method falan yazmayınca GET çalışıyor sanırım denicem

    return fetchedSoldOffers.json()
  }
  //Notification için seenByseller ve buyyer 'ı true yapıyor
  export async function setSeenAllTrue():Promise<[SoldOffer]> {
    const fetchedSoldOffers = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/setSeenAllTrue`,{
      method: "POST",
      credentials: "include",
    })

    return fetchedSoldOffers.json()
  }
  //Deliver Order butonuna basınca offer credentials set ediyor
  export async function setSoldOfferCredentials(offerCredentials:SoldOfferForm, soldOfferId:string):Promise<SoldOffer> {
    const body={offerCredentials,soldOfferId}
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/setSoldOfferCredentials`,{
      method:"POST",
      headers:{
        "Content-Type": "application/json",
      },credentials: "include",
      body: JSON.stringify(body)

    })

    return response.json()
  }

  //EditRatingForm save butonuna basınca rating save ediyor
  export async function editSoldOfferRating(ratingData:SoldOfferEditRatingForm, soldOfferId:string) {
    const body={ratingData,soldOfferId}
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/editSoldOfferRating`,{
      method:"POST",
      headers:{
        "Content-Type": "application/json",
      },credentials: "include",
      body: JSON.stringify(body)

    })

    return response.json()
  }

  export async function setSoldOfferStage(offerStage:string, soldOfferId:string):Promise<SoldOffer> {
    const body={offerStage,soldOfferId}
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/offers/setSoldOfferStage`,{
      method:"POST",
      headers:{
        "Content-Type": "application/json",
      },credentials: "include",
      body: JSON.stringify(body)

    })

    return response.json()
  }

//#region LOGIN LOGOUT SIGNUP  GETLOGGEDINUSER

  export interface LoginCredentials{
    username: string,
    password: string
  }

  export async function login(credentials:LoginCredentials): Promise<User> {
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/login`,{
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(credentials)
    })
    return response.json()

  }

  export interface SignUpCredentials{
    username: string,
    email: string,
    password: string
  }

  export async function signUp(credentials:SignUpCredentials) {
    const response= await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/signup`,{
        method: "POST",
        headers:{
            "Content-Type": "application/json",
        },
        credentials: "include",
        body: JSON.stringify(credentials)


    })

    return response.json()
  }

  export async function logout() {
     await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/logout`, {method:"POST",credentials: "include"}  //logout controlde zaten res kısmında sadece status var json body yok
    )
  } 

  export async function getLoggedInUser() {
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users`, {method: "GET",credentials: "include"})

    return response.json()
  }

  export async function fetchUsername(_id:string) {
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/fetchUsername/?_id=`+_id,{credentials: "include"})
    return response.json()
  }

  export async function fetchUser(_id:string) {
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/fetchUser/?_id=`+_id,{credentials: "include"})
    return response.json()
  }

  export async function getloggedInUserId() {
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/getloggedInUserId`,{credentials: "include"})
    return response.json()
  }

  export async function fetchloggedInUser() {
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/fetchloggedInUser`,{credentials: "include"})
    return response.json()
  }

  export async function fetchUserIdByUsername(username:string): Promise<{ id: string; month: number; fullYear: number }> {
    const response = await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/fetchUserIdByUsername/?username=` + encodeURIComponent(username),{credentials: "include"})
    return response.json()
  }

  export async function setWritingTo(_id:string, toNullCheck:boolean, selectedConversationId:string) {
      await fetchData(`${process.env.REACT_APP_BACKEND_URL}/api/users/setWritingTo/?_id=`+_id+"&toNullCheck="+toNullCheck+"&selectedConversationId="+selectedConversationId,{
        method: "POST",
        credentials: "include",
      })
  }

  

//#endregion



