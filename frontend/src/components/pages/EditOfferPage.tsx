import { Container } from "react-bootstrap"
import { useLocation, useNavigate } from "react-router-dom"
import OfferForm from "../serviceForms/OfferForm"
import { useSelector } from "react-redux"
import { RootState } from "../../store/store"
import { useEffect } from "react"
import { toast } from "react-toastify"


const EditOfferPage = () => {

    const location = useLocation()
    const navigate = useNavigate()
    // const searchParams = new URLSearchParams(location.search)
    
    const offer = location.state.offer
    const user = useSelector((state: RootState) => state.user.user)

    useEffect(()=>{
        if(user && offer){
            if(user._id !== offer.sellerId && user.role !== 'admin' ){
                {toast.error("no access for this offer")}
                navigate('/')
            }
        }
    },[user,offer])



    // const offerId = location.state.id
    // const offerServiceName = location.state.serviceName
    // if(!offerId || !offerServiceName){
    //     throw new Error("offerId ya da serviceName yok")
    // }
    // //const {offer}= location.state //destructure kullanıyor direkt.
    // //const offer= location.state.offer //üsttekiyle aynı işlev
    
    // async function fetchOffer() {
    //     let fetchedOffer
    //     if(offerServiceName && offerId){
    //     fetchedOffer = await OffersApi.fetchOffer(offerServiceName, offerId)
    //     setOffer(fetchedOffer)
    //     }
    // }

    // useEffect(()=>{
    //     document.body.style.backgroundColor= "#FAFAFA"
    //     fetchOffer()
    // },[])
    // const [offer, setOffer] = useState<any>()


    return(
        <>
            <br/>
            {offer &&
            <Container>

                {<OfferForm
                offer={offer}
                categoryName={offer.categoryName}
                serviceName={offer.serviceName.slice(offer.categoryName.length)}/>}

                {/* {(offer.serviceName === "LolAccount") && 
                <LolAccountForm
                offer={offer}
                />
                } */}

            
            </Container>
            }
        </>
    )
}

export default EditOfferPage