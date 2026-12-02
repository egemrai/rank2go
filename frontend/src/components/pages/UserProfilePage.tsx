import { Navigate, useNavigate, useParams } from "react-router-dom";
import style from "../../styles/UserProfilePage.module.css";
import { Button, Card, Col, Container, Modal, ModalBody, Row } from "react-bootstrap";
import React, { useEffect, useMemo, useState } from "react";
import * as OffersApi from "../../network/offers_api";
import { PublicReview } from "../../models/SoldOffer";
import { OfferSmall } from "../../models/offerSmall";
import { UserProfileRatingBoughtOffer, UserProfileRatingSoldOffer } from "../UserProfileRatingSoldOffer";

interface ProfileData {
    username: string;
    user: { id: string; month: number; fullYear: number };
    offers: OfferSmall[];
    reviews: PublicReview[];
}
const emptyOffers: OfferSmall[] = [];
const emptyReviews: PublicReview[] = [];

const UserProfilePage = () => {
    const URLparams = useParams<{ username: string }>();
    const username = URLparams.username ?? "";
    const navigate = useNavigate();
    const [profile, setProfile] = useState<ProfileData>();
    const [failure, setFailure] = useState<{ username: string; message: string }>();
    const [showRatingOffersModal, setShowRatingOffersModal] = useState(false);
    const [ratingRowIndex, setRatingRowIndex] = useState("positive");
    const [ratingSortIndex, setRatingSortIndex] = useState("all");
    const [ratingOfferShowCount, setRatingOfferShowCount] = useState(1);
    const current = profile?.username === username ? profile : undefined;
    const user = current?.user;
    const offers = current?.offers ?? emptyOffers;
    const totalOffers = current?.reviews ?? emptyReviews;
    const month = user ? new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(2000, user.month, 1)) : "";
    const allTimePositive = useMemo(() => totalOffers.filter(offer =>
        (offer.sellerId === user?.id ? offer.sellerRating : offer.buyerRating) === "positive"), [totalOffers, user?.id]);
    const allTimeNegative = useMemo(() => totalOffers.filter(offer =>
        (offer.sellerId === user?.id ? offer.sellerRating : offer.buyerRating) === "negative"), [totalOffers, user?.id]);
    const positivePercent = totalOffers.length ? allTimePositive.length * 100 / totalOffers.length : 0;
    const negativePercent = totalOffers.length ? allTimeNegative.length * 100 / totalOffers.length : 0;

    useEffect(() => {
        let active = true;
        setFailure(undefined);
        setShowRatingOffersModal(false);
        setRatingOfferShowCount(1);
        setCurrentCategoryIndex(0);
        setSelectedService("");
        if (username) {
            void (async () => {
                try {
                    const [userInfo, fetchedOffers] = await Promise.all([
                        OffersApi.fetchUserIdByUsername(username), OffersApi.fetchOffersForUserProfile(username),
                    ]);
                    const [bought, sold] = await Promise.all([
                        OffersApi.fetchBoughtOffersWithId(userInfo.id), OffersApi.fetchSoldOffersWithId(userInfo.id),
                    ]);
                    if (active) setProfile({ username, user: userInfo, offers: fetchedOffers, reviews: [...bought, ...sold] });
                } catch (error) {
                    if (active) setFailure({ username, message: error instanceof Error ? error.message : "Unable to load profile." });
                }
            })();
        }
        return () => { active = false; };
    }, [username]);

    useEffect(() => {
        const previous = document.body.style.backgroundColor;
        document.body.style.backgroundColor = "#FAFAFA";
        return () => { document.body.style.backgroundColor = previous; };
    }, []);

    useEffect(() => { setRatingOfferShowCount(1); }, [ratingRowIndex, ratingSortIndex]);

    //CATEGORY KISMI
    const [clickIndex, setClickIndex]= useState(0)
    const [selectedCategory, setSelectedCategory] = useState("")

    useEffect(() => {//CATEGORY BAŞLANGIC DEĞER ATAMA KISMI, İLK CATEGORY DİREKT SEÇİLİYOR
        try {
            setClickIndex(0);
            setSelectedCategory(offers[0]?.categoryName ?? "");
            setCurrentCategoryIndex(0);
            if (offers.length > 0) {
                const firstCategory = offers[0].categoryName
                setClickIndex(0)
                setSelectedCategory(firstCategory)
            }
        } catch (error) {
            console.error(error)
        }
    },[offers])

    const categoryValues = offers.reduce((acc:Record<string, number>,obj)=>{
        const key = obj["categoryName"]
        acc[key] = (acc[key]||0)+1
        return acc
    },{})
    
    const arrayCategoryValues=  Object.entries(categoryValues) //object halindeki key ve valueları, array'e çevirdim

    const perPageCategory= 4
    const totalCategory = arrayCategoryValues.length
    const [currentCategoryIndex, setCurrentCategoryIndex] = useState<number>(0)


    const categoryValueCols = (arrayCategoryValues.map((category,index)=>{
        return <Col key={index} as={Button}
         onClick={()=>{
            setClickIndex(index)
            setSelectedCategory(category[0])
         }}
        className={index===clickIndex
            ?`${style.categoryColClicked} ${style.categoryCol}`
            :`${style.categoryCol}`}>
                {`${category[0]} (${category[1]}) `}</Col> 
    })).slice(perPageCategory*currentCategoryIndex,(currentCategoryIndex+1)*perPageCategory)


    // SERVICE KISMI
    const [arrayReducesServices, setArrayReducesServices]= useState<any>([])
    const [selectedService, setSelectedService]= useState<any>("")

function setServiceRow(){
    const newFiltredOffers = offers.filter((offer:any)=>{
        return offer["categoryName"]=== selectedCategory
    })

    const reducesServices= newFiltredOffers.reduce((acc: Record<string,number>,obj)=>{
        const value = obj["serviceName"]
        acc[value] = (acc[value] ||0)+1
        return acc
    },{})

    const arrayServices= Object.entries(reducesServices)
    setArrayReducesServices(arrayServices)
}
    //SERVICE COL SİTEDE GÖSTERME KISMI
    const serviceValueCol= arrayReducesServices.map((service:any,index:any)=>{
       return <Col key={index} className={`${style.serviceCol}`}>
                <Button className={
                    arrayReducesServices.length>4
                    ?`${style.serviceButton}`
                    :`${style.serviceButtonMore4}`
                    }
                    onClick={()=>setSelectedService(service[0])}>
                    {service[0].replace(selectedCategory,"")}({service[1]})
                </Button>
            </Col>
    })

    useEffect(()=>{
        setServiceRow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    },[selectedCategory,offers])

    //SERVICE TIKLAYINCA OFFERSPAGE GONDER
    function showOffers():void{
        navigate("/category/" + selectedCategory +"/" + selectedService.replace(selectedCategory,"")+"/?page=1&username="+encodeURIComponent(username),)
    }

    useEffect(()=>{
        if(selectedService!==""){
            showOffers()
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    },[selectedService])

    const selectedRatings = (ratingRowIndex === "positive" ? allTimePositive : allTimeNegative).filter(offer =>
        ratingSortIndex === "all" || (ratingSortIndex === "seller" ? offer.sellerId === user?.id : offer.buyerId === user?.id));
    const ratingSoldOffersGrid = selectedRatings.slice(0, ratingOfferShowCount).map(offer =>
        offer.sellerId === user?.id
            ? <UserProfileRatingSoldOffer key={offer._id} offer={offer} />
            : <UserProfileRatingBoughtOffer key={offer._id} offer={offer} />);

    if (!username) return <Navigate to="/" replace />;
    if (failure?.username === username) return <Container><p role="alert">{failure.message}</p></Container>;
    if (!current) return <Container><p>Loading profile...</p></Container>;

    return(
        <>
        <Container>
            <div className={`${style.profile_offersDiv}`}>
                <Card className={`${style.profileCard}`}>
                    <div className={`${style.cardInsideDiv}`}>

                        <span className={`${style.username} `}>{URLparams.username}</span>
                        
                        <div className={`${style.dateDiv}`}>
                            <div className="">
                                <span>Member since</span>
                            </div>
                            <div className="">
                                <span>{`${month +" "+ user?.fullYear}`}</span>
                            </div>
                        </div>

                        <p className= {`${style.marginTB2} border-top`}></p>

                        <div className={`${style.dateDiv}`}>
                            <div className="">
                                <span >Total orders</span>
                            </div>
                            <div className="">
                                <span > {totalOffers.length}</span>
                            </div>
                        </div>

                        <p className= {`${style.marginTB2} border-top`}></p>

                        <div className={`${style.dateDiv}`}>
                            <div className="">
                                <p>All time rating</p>
                            </div>
                            <div className={`${style.dateDiv}`}>
                                <div className={`${style.text_green}`}>  {/* totaloffers alltimepositive*/}
                                    <p onClick={()=>{setShowRatingOffersModal(true);setRatingRowIndex("positive")}}>{positivePercent.toFixed(2)}%</p>
                                    
                                </div>
                                <div className={`${style.text_red}`}>
                                    <p onClick={()=>{setShowRatingOffersModal(true);setRatingRowIndex("negative")}}>{negativePercent.toFixed(2)}%</p>
                                </div>
                                
                            </div>
                        </div>

                    </div>
                       
                    
                </Card>

                <div className={`${style.offersDiv}`}>
                    <p>All Offers</p>
                    <Card className={`${style.offersCard}`}>
                        

                        <div className={`${style.categoryDiv}`}>
                            <Button id="solbuton"
                            onClick={()=>setCurrentCategoryIndex(currentCategoryIndex-1)}
                            disabled= {currentCategoryIndex===0}
                             className={currentCategoryIndex===0
                                ?`${style.categoryLeft} ${style.invis}`
                                :`${style.categoryLeft} `
                             }     
                                >{"<"}
                             </Button>

                            <Row className={`${style.categoryRow}`} sm={4}>
                                {offers.length>0
                                ?categoryValueCols
                                :"eleman yok"
                                }
                                
                                
                            </Row>
                            <Button
                            onClick={()=>setCurrentCategoryIndex(currentCategoryIndex+1)}
                            disabled= {currentCategoryIndex=== Math.ceil(totalCategory/4)-1 || totalCategory===0}
                             className={currentCategoryIndex=== Math.ceil(totalCategory/4)-1 || totalCategory===0
                             ?`${style.categoryRight} ${style.invis}`
                             :`${style.categoryRight}`}>{">"}</Button>
                        </div>
                       

                        

                        <br></br>

                        <div className={`${style.serviceDiv}`}>
                            <Row className={`${style.serviceRow}`} xl={4}>
                                {offers.length>0
                                ?serviceValueCol
                                :"eleman yok"
                                }
                                
                                
                            </Row>
                            
                            
                        </div>
                    </Card>
                </div>
            </div>
            </Container>

            {showRatingOffersModal && 
            <Modal  show={true} onHide={()=>setShowRatingOffersModal(false)}>
                <ModalBody className={`${style.viewRatingModal}`}>
                    <Modal.Title>{`${URLparams.username}'s orders`}</Modal.Title>

                    <Col  className={`${style.viewRatingCol}`}>
                        <Row as={Button} onClick={()=>setRatingRowIndex("positive")} 
                            className={ratingRowIndex==="positive"
                                ?`${style.positiveRatingRowClicked} ${style.viewRatingRow}` 
                                :`${style.viewRatingRow}`
                            }
                            >
                            <span>Positive rating</span>
                        </Row>
                        <Row as={Button} onClick={()=>setRatingRowIndex("negative")} 
                            className={ratingRowIndex==="negative"
                                ?`${style.negativeRatingRowClicked} ${style.viewRatingRow}` 
                                :`${style.viewRatingRow}`
                            }>
                            <span>Negative rating</span>
                        </Row>
                    </Col>
                    <div className={`${style.allRadioDiv}`}>
                        <label className={`${style.ratingRadioDiv}`}>
                            <span>All</span> 
                            <input checked={ratingSortIndex === "all"} onChange={()=>setRatingSortIndex("all")} className={`${style.radio}`} type="radio" name="rating" value="positive" />
                        </label >

                        <label className={`${style.ratingRadioDiv}`}>
                            <span>As Seller</span>  
                            <input checked={ratingSortIndex === "seller"} onChange={()=>setRatingSortIndex("seller")} className={`${style.radio}`} type="radio" name="rating" value="positive" />
                        </label>

                        <label className={`${style.ratingRadioDiv}`}>
                            <span>As Buyer</span> 
                            <input checked={ratingSortIndex === "buyer"} onChange={()=>setRatingSortIndex("buyer")} className={`${style.radio}`} type="radio" name="rating" value="positive" />
                        </label>
                    </div>
                    
                    {ratingSoldOffersGrid?.length >0
                    ?<>
                    {ratingSoldOffersGrid}
                    {selectedRatings.length > ratingSoldOffersGrid.length && <Button onClick={()=>setRatingOfferShowCount(e=>e+1)} className={`${style.serviceButtonMore4}`}>Show more</Button>}
                    </>
                    :<p>empty</p>
                    }
                    
                </ModalBody>
            </Modal>
            }
            
        </>
    )
}

export default UserProfilePage