import { Card, Dropdown } from "react-bootstrap"
import { useNavigate } from "react-router-dom"
import style from "../styles/ManageOffersPanelOffer.module.css"
import {adminPagePanelHeaders} from '../utils/adminPageStuff'

interface AdminPagePanelCardProps{
    data: any
    type: 'offers' | 'users'
    refetchData: ()=> void
}

const AdminPagePanelCard = ({data,type,refetchData}:AdminPagePanelCardProps) =>{

    const navigate = useNavigate()

    const dataOrderArray = adminPagePanelHeaders[type].data
    

    const editDataAsAdmin = () => {
        if(type === 'offers'){
            navigate("/editOffer", { state: { offer: data } })
        // navigate("/editOffer", { state: { offer: offer, id: offer._id, serviceName: offer.serviceName } })
        }
        else if(type === 'users'){
            navigate("/editOffer", { state: { offer: data } })
        }
    }

    const deleteDataAsAdmin = async (data:any,type:string) => {
        //await services_api.deleteOffer(deleteOfferData)
        //BURAYA APİ EKLE, DATA VE TİP(USER,OFFER) HANGİSİ OLURSA ORDA AYARLA SİL
        refetchData()
    }

    //card dataları karmaşık olmasın diye buraya yazdım
    let e0,e1,e2,e3,e4,e5,e6,e7,e8
    e0 =  data[dataOrderArray[0]] || '' // title/username
    e1 =  data[dataOrderArray[1]] || '' //  _id
    if(type === 'offers' && data.categoryName && data.serviceName){
        e2 =    data.categoryName +"-"+ data.serviceName.replace(data.categoryName,"")  || 2// Lol-Account kısmı
    }
    else if(type === 'users'){
        e2 =    data[dataOrderArray[2]]  || 'ege'  // email
    }
    e3 = data[dataOrderArray[3]] || '' //  online/stock
    e4 = data[dataOrderArray[4]] || '' //  role/currency
    e5 = data[dataOrderArray[5]] || '' //  -/price

    return (
        <>
        <Card className={style.card}>
            <div className={style.cardDiv}>
                <div className={style.titleDiv}>
                    <h6 className={style.title}>{e0}</h6>
                    <p className={style.idServiceP}>id:{e1}</p>
                    <p className={style.idServiceP}>{e2}</p>
                </div>
                <div className={style.test}>{e3}</div>
                <div className={style.test}>{e4}</div>
                <div
                    className={style.test}>{e5}
                    
                 </div>
                <Dropdown>
                <Dropdown.Toggle className={style.toggle} variant="Primary" id="dropdown-basic">
                    ⌘
                </Dropdown.Toggle>

                <Dropdown.Menu>
                    <Dropdown.Item onClick={()=>{editDataAsAdmin()}}>Edit Offer</Dropdown.Item>
                    <Dropdown.Item onClick={()=>{deleteDataAsAdmin(data,type)}}>Delete Offer</Dropdown.Item>
                </Dropdown.Menu>
                
                </Dropdown>
            </div>
                
            
        </Card>

        </>
    )
}

export default AdminPagePanelCard