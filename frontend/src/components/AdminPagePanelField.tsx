import style from "../styles/ManageOffersPanelOffer.module.css"
import AdminPagePanelCard from "./AdminPagePanelCard"
import {adminPagePanelHeaders} from '../utils/adminPagePanelHeaders'

interface AdminPagePanelFieldProps{
    allData: any
    type: 'users' | 'offers'
    refetchData: ()=> void

}

const AdminPagePanelField = ({allData,type,refetchData}:AdminPagePanelFieldProps) => {

    const headerOrderArray = adminPagePanelHeaders[type].headers

    const cardGrid = allData.map((singleData:any)=>{

        return <AdminPagePanelCard
                data={singleData}
                type={type}
                refetchData={refetchData}
        />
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

        {allData.count > 0 && cardGrid}
    </>
    )
}

export default AdminPagePanelField