import { Container, Form } from 'react-bootstrap'
import style from '../../styles/AdminPage.module.css'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import Select from 'react-select'
import { firstSelectOptions, secondSelectOptions, thirdSelectOptions, firstSelectDefaultValue, adminPageAllTypes, SecondKey, ThirdKey, neededSelectCount } from '../../utils/adminPageStuff'
import * as elasticSearch_api from "../../network/elasticSearch_api"
import FilterField from '../searchFilters/OffersPage/FilterField'
import searchFilters from '../../utils/searchFilters'
import searchSorts from '../../utils/searchSorts'
import AdminPagePanelField from '../AdminPagePanelField'
import Pagination from '../Pagination'

const AdminPage = () =>{

    const location = useLocation()
    const navigate = useNavigate()

    const [searchParams, setSearchParams] = useSearchParams()
    // const searchParams = new URLSearchParams(location.search)
    const pageURL = searchParams.get("page")
    const filterURL = searchParams.get("filter")
    const sortURL = searchParams.get("sort")
    const firstSelectURL = searchParams.get("firstSelect")
    const secondSelectURL = searchParams.get("secondSelect")
    const thirdSelectURL = searchParams.get("thirdSelect")
    
    
    const selectLockURL = searchParams.get("selectLock")


    //PAGINATION AYARLAMA KISMI
    const safePage = Math.max(1,
        Math.floor(Number(pageURL)) || 1
    )

    const [panelData, setPanelData]= useState<any[]>([])
    const [secondLock, setSecondLock]= useState<boolean>(false) // filter ve sort set olmadan data fetch etmeyi engelleyen kilit
    
    const [firstLock, setFirstLock]= useState<boolean>(false) // direkt select, filter ve sort ayarlarını yapmak için kilit

    const [currentPage, setCurrentPage] = useState<number>(safePage)
    const [lastPage, setlastpage] = useState<number>(2)

    const [filter, setFilter] = useState<string>('')
    const [sort, setSort] = useState<string>('')

    const [filterName, setFilterName] = useState<string>('users') //searchfilterda object keyleri ile offer serviceNameler aynı yazdığım için tekrar alt satırdaki serviceName kullanmaya gerek yok.
    // const [serviceName, setServiceName] = useState<any>(null)  // type offer olursa 
    const [sortName, setSortName] = useState<string>('users')
    
    const [panelType, setPanelType] = useState<any>('users') // 
    const [secondSelectData, setSecondSelectData] = useState<any>() //  2.select için seçilen options datası
    const [thirdSelectData, setThirdSelectData] = useState<any>() //  3.select için seçilen options datası

    
    

    const [selectLock, setSelectLock] = useState<number>(1)  // UIda kaç tane select görünmesi gerektiğini belirlemek için

    const [resetTrigger, setResetTrigger] = useState<boolean>(false) //reach hook form reset() childda olduğu için oraya useEffect tetiklemek için trigger kullandım
    
    const [mountEnded, setMountEnded] = useState<boolean>(false) //reach hook form reset() childda olduğu için oraya useEffect tetiklemek için trigger kullandım
    
    

    
    

    const {
               watch,
               control,
                setValue } = useForm()
    
    const [first, second, third] = watch(["first","second","third"])  

    const formValues= useWatch({control})

    const selectNumberLock = Number(selectLock ?? 0)

    function setSelectDataOnMount(){
       
        // if(firstSelectURL){
        //     setSortName(firstSelectURL.toString())
        //     console.log('sortName:',firstSelectURL)
        // }

        // if(selectLockURL ){
        //     setSelectLock(Number(selectLockURL)) 
        // }

        // if(thirdSelectURL && secondSelectURL){
        //     setFilterName(secondSelectURL.toString().concat(thirdSelectURL.toString()))
        // }
        // else if(secondSelectURL){
        //     setFilterName(secondSelectURL.toString())
        // }
        // else if(firstSelectURL){
        //     setFilterName(firstSelectURL.toString())
        // }

        
        
        if(firstSelectURL ){
            const selectedOption = firstSelectOptions.find((opt)=>{
                return(
                    opt.value === firstSelectURL
                )
            })
            console.log('firstSelectURL:',selectedOption)
            setValue('first',selectedOption) 
        }
       
        
        setFirstLock(true) 
    }    

    function setFilterAndSortOnMount(){
        console.log('selectLockURL:',selectLockURL)
        console.log('paneltype:',panelType)
        const typeCount = neededSelectCount[firstSelectURL as adminPageAllTypes]
        if (secondSelectURL && firstSelectURL && typeCount > 1){
            const selectedOption = secondSelectOptions[firstSelectURL as SecondKey].find((opt:Record<string,string>)=>{
                return (
                    opt.value === secondSelectURL
                )
            })
            console.log('secondSelectURL:',selectedOption)
            setValue('second',selectedOption) 
        }
        if (thirdSelectURL && secondSelectURL && typeCount > 2){
            const selectedOption = thirdSelectOptions[secondSelectURL as ThirdKey].find((opt:Record<string,string>)=>{
                return (
                    opt.value === thirdSelectURL
                )
            })
            console.log('thirdSelectURL:',selectedOption)
            setValue('third',selectedOption) 
        }
        
        if(filterURL ){
            setFilter(filterURL) 
            console.log('ege')
        }
        if(sortURL ){
            console.log('sortURL:',sortURL)
            setSort(sortURL.toString())
            
        }
        else{
            const sort = 'Newest'
            searchParams.set('sort', sort)
            setSort(sort)
        }
        if(pageURL ){ 
            searchParams.set('page', currentPage.toString())
            console.log('ege4')
        }
        
        // navigate({
        //         pathname: location.pathname,        // console.log(location.pathname)       =   /category/Lol/Account/
        //         search: searchParams.toString(),    // console.log(searchParams.toString()) =   page=1&filter=%257B%2522searchInput%2522%253A%2522%2522%252C%2522Server%2522%253A%255B%2522LAN%2522%255D%252C%2522Champions%2522%253A%2522130%252B%2522%257D
        //     },
        //     { replace: true }
        // )
        
        setSecondLock(true) 
    }    

    const searcWithFilter = (credentials:any)=>{ // setState kısmında da sort ve filter var, scope içindekiyle karışmasın diye sonuna '_' ekledim
        const {sort:sort_, ...filter_} = credentials  
        //filter stringify edildi, sort zaten string olduğu için gerek yok
        const stringifiedFilter = JSON.stringify(filter_)

        searchParams.set('sort', sort_)
        searchParams.set('filter',stringifiedFilter)
        
        console.log('formValues:',formValues)

        
        setFilter(stringifiedFilter)
        setSort(sort_)
        
        setSearchParams(searchParams)

        getData(stringifiedFilter,sort_,neededSelectCount[first.value as adminPageAllTypes])  //en sonda offerları çekiyorum, filter ve sort eklenince
    }


    //DATA FETCH KISMI
    let fetchedPanelData:any
    const getData= async(filter:string,sort:string,typeCount:number,panelTypeParam?:string, twoOrMoreSelectParam?:string) => {
       const getDataPanelType = panelTypeParam || panelType
        try {
            setSearchParams(searchParams)
            
            if(twoOrMoreSelectParam){// second ve third değiştiğinde 3.param olan filterName aynı useEffect içinde render olmadığı için useEffect içinde ekstra 'twoOrMoreSelectParam' isimli parametre kullandım.
                fetchedPanelData = await elasticSearch_api.fetchAdminPanelDataViaElasticSearch(filter,sort,currentPage,getDataPanelType,twoOrMoreSelectParam)
            }
            else if(typeCount >1){// LolAccount falan seçmek için
                fetchedPanelData = await elasticSearch_api.fetchAdminPanelDataViaElasticSearch(filter,sort,currentPage,getDataPanelType,filterName)
            }
            else{
                fetchedPanelData = await elasticSearch_api.fetchAdminPanelDataViaElasticSearch(filter,sort,currentPage,getDataPanelType)
            }
            
            const {panelData,totalPanelDataCount,limit} = fetchedPanelData
            
            setPanelData(panelData)
            setlastpage(Math.ceil(totalPanelDataCount/limit))
            
            if(Math.ceil(totalPanelDataCount/limit) < currentPage){ 
                setCurrentPage(Math.ceil(totalPanelDataCount/limit) < 1
                                ? 1                                //ürün olmazsa page'i 1 yapıyor
                                : Math.ceil(totalPanelDataCount/limit))//total sayfa 4 olup, url page 4ten büyük olursa offerlar ve pagination kısmı görünmüyor; yani current totalden büyük olunca, current'ı totale eşitliyor
            }

            setMountEnded(true) // ilk getData sonrası select değişince, diğerlerini de otomatik ilk option datasını seçicek. İlk mount linkten olursa etkilememek için.

        } catch (error) {
            console.error(error)
            // alert(error+ query)
        }
    }



    

    useEffect(()=>{
        try {
            if(first){
                const typeCount = neededSelectCount[first.value as adminPageAllTypes]
                setResetTrigger((prev)=>!prev)
                setPanelType(first.value)
                // setTypeCount(neededSelectorCount[first.value as adminPageAllTypes])
                setSortName(first.value)
                setSort('Newest')
                setFilter('')
                setSelectLock(typeCount)
                searchParams.set('selectLock', typeCount.toString())
                searchParams.set('firstSelect',first.value)
                searchParams.delete('filter')

                if(typeCount === 1){
                    searchParams.delete('secondSelect')
                    searchParams.delete('thirdSelect')
                    setFilterName(first.value)
                    
                    setValue('second',null)
                    setValue('third',null)
            
                    getData(filter,sort,typeCount,first.value)
                }
                else if(typeCount >1){
                    if(mountEnded){ //!secondSelectURL
                        setValue('second',secondSelectOptions[first.value as SecondKey][0]) //react-selector datayı object istediği için data bu-> { value: "Lol", label: "Lol" }
                    }
                    
                    setSecondSelectData(secondSelectOptions[first.value as SecondKey])
                }
                
            }
        } catch (error) {
            console.error(error)
        }
        
    },[first])

    useEffect(()=>{
        if(second){
            const typeCount = neededSelectCount[first.value as adminPageAllTypes]
            setResetTrigger((prev)=>!prev)
            setFilter('')
            searchParams.delete('filter')
            if(typeCount === 2){
                //2 countluk bi şey çıkarsa burayı doldur
                getData(filter,sort,typeCount,first.value,second.value.toString()) // burası 2 count select için örnek getData satırı
                setThirdSelectData(null)           
            }
            else if(typeCount >2){
                if(mountEnded){ // !thirdSelectURL
                    setValue('third',thirdSelectOptions[second.value as ThirdKey][0])
                }
                setThirdSelectData(thirdSelectOptions[second.value as ThirdKey])
                searchParams.set('secondSelect',second.value)
            }
        }
        
    },[second])


    useEffect(()=>{
        if(third){
            const typeCount = neededSelectCount[first.value as adminPageAllTypes]
            setResetTrigger((prev)=>!prev)
            setFilter('')
            searchParams.delete('filter')
            if(typeCount === 3){
                // searchParams.set('firstSelect',first.value)
                // searchParams.set('secondSelect',second.value)
                searchParams.set('thirdSelect',third.value)
                // navigate({
                //         pathname: location.pathname,        // console.log(location.pathname)       =   /category/Lol/Account/
                //         search: searchParams.toString(),    // console.log(searchParams.toString()) =   page=1&filter=%257B%2522searchInput%2522%253A%2522%2522%252C%2522Server%2522%253A%255B%2522LAN%2522%255D%252C%2522Champions%2522%253A%2522130%252B%2522%257D
                // },
                // { replace: true })
                setFilterName(second.value.toString().concat(third.value.toString()))
                // setSearchParams(searchParams)
                getData(filter,sort,typeCount,first.value,second.value.toString().concat(third.value.toString()))
                
            }
        }
        
        
    },[third])

    useEffect(()=>{
        setSelectDataOnMount()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    },[])

    useEffect(()=>{
        if(firstLock){
            setFilterAndSortOnMount()
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    },[firstLock])

    // useEffect(()=>{
    //     if(secondLock){
    //         getData(filter,sort,neededSelectCount[first.value as adminPageAllTypes])
    //     }
    // // eslint-disable-next-line react-hooks/exhaustive-deps
    // },[secondLock])

    useEffect(()=>{
        if(secondLock){
           searchParams.set('page',currentPage.toString())
            navigate({
                pathname: location.pathname,
                search: searchParams.toString()}, { replace: true }
                )
            
            getData(filter,sort,neededSelectCount[first.value as adminPageAllTypes])
        }
        
    },[currentPage])

    const egem = ()=>{
        console.log('filter',filter)
        setResetTrigger((prev)=>!prev)

        searchParams.set('ege', 'egegegeg') 
                    
                    
                    setSearchParams(searchParams)
    }

    return(
        <>

            <Container>
                <button onClick={egem}>egem</button>
            <br/>

                <Form>
                    <Form.Group>
                    <Form.Label></Form.Label>
                    <span>Type:</span>
                    
                    <Controller
                        name="first"
                        control={control}
                        defaultValue={firstSelectDefaultValue}
                        render={({ field }) => (
                        <Select
                            {...field}
                            // onChange={(e)=>{setResetTrigger((prev)=>!prev);setValue('first',e)}}
                            options={firstSelectOptions}
                            isDisabled={false}
                            isSearchable={true}
                            isLoading={false}
                            placeholder="Choose category"
                        />
                        )}
                    />
                    </Form.Group>
                    
                    <br/>

                    {selectLock >= 2 &&
                    <Form.Group>
                    <Form.Label></Form.Label>
                    <span>Service:</span>
                    <Controller
                        name="second"
                        control={control}
                        //defaultValue={null}
                        render={({ field }) => (
                        <Select
                            {...field}
                            // onChange={(e)=>{setResetTrigger((prev)=>!prev);setValue('second',e)}}
                            options={secondSelectData}
                            isDisabled={false}
                            isSearchable={true}
                            isLoading={false}
                            placeholder="Choose service"
                        />
                        )}
                    />
                    </Form.Group>
                    }

                    <br/>

                    {selectLock >= 3 &&
                    <Form.Group>
                    <Form.Label></Form.Label>
                    <span>Category:</span>
                    
                    <Controller
                        name="third"
                        control={control}
                        // defaultValue={ege}
                        render={({ field }) => (
                        <Select
                            {...field}
                            // onChange={(e)=>{setResetTrigger((prev)=>!prev);setValue('third',e)}}
                            options={thirdSelectData}
                            isDisabled={false}
                            isSearchable={true}
                            isLoading={false}
                            placeholder="Choose category"
                        />
                        )}
                    />
                    </Form.Group>
                    }

                </Form>

                {filterName &&
                <FilterField
                filterData={searchFilters[filterName]} // 
                searchWithFilter={searcWithFilter}
                stringifiedFilter={filter}
                stringifiedSort={sort}
                sortName={sortName}
                resetTrigger={resetTrigger}
                />
                 }

                {panelData.length>0
                ? <>
                
                <AdminPagePanelField
                allData={panelData}
                type={panelType}
                refetchData={()=>{}}
                />

                <Pagination
                currentPage={currentPage}
                lastPage={lastPage}
                setCurrentPage={setCurrentPage}
                usingRedux={false}
                />

                </>
                : 
                <p>ürün yok</p>
                }
            
            </Container>
            
            
        </>
    )
}

export default AdminPage

