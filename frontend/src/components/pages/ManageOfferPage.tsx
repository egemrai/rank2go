import { useEffect, useState } from "react"
import { Button, Container, Form } from "react-bootstrap"
import * as OfferApi from "../../network/offers_api"
import style from "../../styles/ManageOfferPage.module.css"
import ManageOffersPanelOffer from "../ManageOffersPanelOffer"
import  * as LolModels  from "../../models/offers/LolOfferModels"
import * as ValorantModels from "../../models/offers/ValorantOfferModels"
import { useLocation } from "react-router-dom"
import Pagination from "../Pagination"



const ManageOfferPage = () => {

    const location = useLocation()
    
    //URL search parametrelerindeki datayı almak için kullandım
    const searchParams = new URLSearchParams(location.search)
    const page = searchParams.get("page")

    const [allOffers, setAllOffers] = useState<any>([])
  
    async function fetchAllOffers() {
        try {
            const fetchedOffers = await OfferApi.fetchOffersForManageOffers()
            
            setAllOffers(fetchedOffers)
             console.log(fetchedOffers)
        } catch (error) {
            console.error(error)
            alert("fetchh manage offers page error")
        }
    }


    useEffect(()=>{
        document.body.style.backgroundColor= "#FAFAFA"
        fetchAllOffers()
        if(page){
            setCurrentPage(Math.trunc(Number(page)))
        }
    }
        ,[])

    //PAGINATION AYARLAMA KISMI
    const [currentpage, setCurrentPage] = useState<number>(1)
    const offersPerPAge = 3;
    const offersLenght = allOffers.length
    const totalPages = Math.ceil(offersLenght/offersPerPAge)
    const startIndex = (currentpage-1)* offersPerPAge

    const allOffersGrid = allOffers.map((offer:LolModels.LolAccount| LolModels.LolBoost|LolModels.LolCoach|LolModels.LolRP|ValorantModels.ValorantAccount|
        ValorantModels.ValorantBoost|ValorantModels.ValorantCoach|ValorantModels.ValorantVP,index:any)=>{
            return(
            <ManageOffersPanelOffer
                offer={offer}
                refetchOffersForManageOffersPage={()=> setAllOffers(allOffers.filter((existingOffer:any)=>{ return existingOffer._id!==offer._id}))} //alt component için fonksiyon, silinen offer'ı  offer listesinden atmak için
                key={index}/>
            )
        
    }).slice(startIndex,startIndex+ offersPerPAge)
       //slice  [0,30) şeklinde çalışıyor 0.eleman var 30. yok, total 30 eleman
    


    return(
        <>
            <Container>
            <br/>
                <div className={style.cardDiv}>
                    <p>Title</p>
                    <p>Stock</p>
                    <p>Currency</p>
                    <p>Price</p>
                    <p>Actions</p>
                </div>
                {allOffersGrid.length>0
                ?
                <> 
                {allOffersGrid}

                <br/>
                
                <Pagination
                currentPage={currentpage}
                setCurrentPage={setCurrentPage}
                lastPage={totalPages}
                usingRedux={false}
                />
                </>

                :<p>HİÇ OFFERIN YOK</p>}
            
            </Container>
        </>
    )
}

export default ManageOfferPage