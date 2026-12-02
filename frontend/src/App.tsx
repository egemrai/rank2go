import React, { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import NavBar from './components/Navbar';
import CategoryPage from './components/pages/CategoryPage';
import ServicesPage from './components/pages/ServicesPage';
import OffersPage from './components/pages/OffersPage';
import NotFoundPage from './components/pages/NotFoundPage';
import LoginPage from './components/pages/LoginPage';
import { User } from './models/user';
import * as offers_api from "./network/offers_api"
import * as chat_api from "./network/chat_api"
import OfferPage2 from './components/pages/OfferPage2';
import CreateOfferPage from './components/pages/CreateOfferPage';
import ManageOfferPage from './components/pages/ManageOfferPage';
import EditOfferPage from './components/pages/EditOfferPage';
import UserProfilePage from "./components/pages/UserProfilePage"
import HomePage from './components/pages/HomePage';
import TransactionPage from './components/pages/TransactionPage';

import connectSocket from "./socket"
import SoldOffersPage from './components/pages/SoldOffersPage';
import BoughtOffersPage from './components/pages/BoughtOffersPage';
import ChatPage from './components/pages/ChatPage';
import { Conversation, Message } from './models/chat';
import ClassCounterTestPage from './components/deneysel/pages/ClassCounterTestPage';
import ReduxTestPage from './components/deneysel/pages/ReduxTestPage';
import AdminPage from './components/pages/AdminPage';
import { fetchUser,clearUser } from './store/features/user/userSlice';
import { useDispatch,useSelector } from 'react-redux';
import { AppDispatch,RootState } from './store/store'
import { toast, ToastContainer } from "react-toastify"


function App() {

  // const [loggedInUser, setLoggedInUser]= useState<null| User>(null)
  const [messageLenght, setMessageLenght] = useState<number>(0) //message butonu rengi ve sayıyı 0lamak için

  const dispatch = useDispatch<AppDispatch>()

  const user = useSelector((state: RootState) => state.user.user)

//   const getUser = async () => {
//     try {
//         // const currentUser = await offers_api.getLoggedInUser()
//         // setLoggedInUser(currentUser)
//     } catch (error) {
//         console.error(error)
        
//     }
// }

  const logOut = async () => {
    try {
      dispatch(clearUser())
      // setLoggedInUser(null)
     
    } catch (error) {
      console.error(error)
    }
  }

  async function fetchMessages() {
          try {
              const userIdResponse = user?._id // await offers_api.getloggedInUserId()
              const conversationsResponse = await chat_api.fetchAllConversations()
              let unseenCount = 0
              conversationsResponse.forEach((conversation: Conversation) => {
                  conversation.messages.forEach((message: Message) => {
                      if (message.senderId._id !== userIdResponse  && message.seenByReceiver === false) {
                          unseenCount++
                      }
                  })
              })
          setMessageLenght(unseenCount)
          } catch (error) {
              alert(error)
          }
      }
  
  function setSocketMessageCount(param?:number){
    if(param){
      setMessageLenght((prev)=>prev-param)
    }
    else{
      setMessageLenght((prev)=>prev+1)
    }
    
  }

  useEffect(()=>{
    dispatch(fetchUser())
  },[])

  useEffect(()=>{
    if(user){
      fetchMessages()
    }
  },[user])


  const [socket,setSocket] = useState<any>()

  useEffect(() => {
   if(user) {
     const newSocket =  connectSocket(user._id.toString()); // burada await ile socket nesnesini alıyoruz
     setSocket(newSocket)
    
     newSocket.on("connect", () => {
    console.log("Sunucuya bağlandık! ID:", newSocket.id)
    // setUserOnline()  //setUserOffline backend server.ts de olduğu için bunu da oraya taşıdım
  });
  
  newSocket.on("serverdanMesaj", (data:any) => {
    alert(data.message + data.from)
    console.log("serverdan mesaj:", data.message);
    console.log("gönderen:", data.from);
  });

  

  newSocket.on("disconnect", () => {
    console.log("Sunucudan bağlantı koptu.");
    //setUserOffline()   //kullanıcı online'ı false yapmayı burda yapmayı denedim, site kapanınca socket emit gelcek bir yer bulamadığı için "on Disconnect" çalışmıyor XD
  });
  // Cleanup
  return () => {
    newSocket.disconnect(); // eski socket kapatılıyor
    newSocket.off("connect");
    newSocket.off("disconnect");
  }
}
// eslint-disable-next-line react-hooks/exhaustive-deps
}, [user]);




  return (
    <>
    <ToastContainer />
    <BrowserRouter>
      <div>
      {/* <NavbarLoggedInView/> */}
         <NavBar
         loggedInUser={user}
        //  signInUsername={loggedInUser?.username}
         onLogoutSuccessfull={logOut}
         socket={socket}
         messageLenght={messageLenght}
         socketMessageCount={setSocketMessageCount}
         /> 

          <Routes>
            <Route path='/' element={<HomePage/>}/>
            <Route path='/login' element={user
                                          ?<NotFoundPage />
                                          :<LoginPage
                                          onLoginSuccess={()=>dispatch(fetchUser())}
                                          onSignupSuccessfull={()=>dispatch(fetchUser())}
                                          />}
                                          />
            <Route path='category' element={<CategoryPage/>}/>
            <Route path='/category/:category' element={<ServicesPage/>}/>
            <Route path='/category/:category/:service' element={<OffersPage/>}/>

            <Route path='/offer' element={<OfferPage2
                                          user={user}
                                          socket={socket}/>}/>

            <Route path='/createOffer' element={<CreateOfferPage/>}/>
            <Route path='/editOffer' element={<EditOfferPage/>}/>
            <Route path='/manageOffer' element={<ManageOfferPage/>}/>
          
            <Route path='/profile/:username' element={<UserProfilePage/>}/>

            <Route path='/soldOffers' element={<SoldOffersPage/>}/>
            <Route path='/boughtOffers' element={<BoughtOffersPage/>}/>

            <Route path='/transaction' element={<TransactionPage/>}/>

            <Route path='/chat' element={<ChatPage 
                                          socket={socket}
                                          socketMessageCount={setSocketMessageCount}/>}/>

            <Route path='/classCounterTest' element={<ClassCounterTestPage/>}/>
            <Route path='/reduxTest' element={<ReduxTestPage/>}/>

            <Route path='/egem/admin' element={<AdminPage/>}/>

            <Route
            path='/*'  //url üsttekilerden biri olmazsa, olanı kullanıyor
            element={<NotFoundPage />}
            />
          </Routes>
      </div>
    </BrowserRouter>
    </>
    );
}

export default App;
