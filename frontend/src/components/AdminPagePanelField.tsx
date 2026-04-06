import style from "../styles/ManageOffersPanelOffer.module.css"
import AdminPagePanelCard from "./AdminPagePanelCard"
import {adminPagePanelHeaders} from '../utils/adminPageStuff'

interface AdminPagePanelFieldProps{
    allData: any
    type: 'users' | 'offers'
    refetchData: ()=> void

}

const AdminPagePanelField = ({allData,type,refetchData}:AdminPagePanelFieldProps) => {

    const headerOrderArray = adminPagePanelHeaders[type].headers

    const cardGrid = allData.map((singleData:any,index:number)=>{

        return (
            <AdminPagePanelCard
                data={singleData}
                type={type}
                refetchData={refetchData}
                key={index}
        />
        )
    })

    return (
    <>
        <div className={style.cardDiv}>
            <p>{headerOrderArray[0]}</p>
            <p>{headerOrderArray[1]}</p>
            <p>{headerOrderArray[2]}</p>
            <p>{headerOrderArray[3]}</p>
            <p>Actions</p>
        </div>

        {allData.length > 0 && cardGrid}
    </>
    )
}

export default AdminPagePanelField