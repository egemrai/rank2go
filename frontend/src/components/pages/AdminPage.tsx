import { Container } from 'react-bootstrap'
import style from '../../styles/AdminPage.module.css'
import { useLocation, useNavigate } from 'react-router-dom'
import { useState } from 'react'

const AdminPage = () =>{

    const location = useLocation()
    const navigate = useNavigate()

    const searchParams = new URLSearchParams(location.search)
    const pageURL = searchParams.get("page")
    const filterURL = searchParams.get("filter")
    const sortURL = searchParams.get("sort")

    const [panelSelector, setPanelSelector] = useState<string>('users')

    //PAGINATION AYARLAMA KISMI
    const safePage = Math.max(1,
        Math.floor(Number(pageURL)) || 1
    )

    const [currentPage, setCurrentPage] = useState<number>(safePage)
    const [lastPage, setlastpage] = useState<number>(2)

    const [filter, setFilter] = useState<string>('')
    const [sort, setSort] = useState<string>('')

    const [type, setType] = useState<string>('users')

    const [filterName, setfilterName] = useState<string>('users')
    const [sortName, setSortName] = useState<string>('users')


    return(
        <>

            <Container>
            <br/>
            
            

            </Container>
            
            
        </>
    )
}

export default AdminPage