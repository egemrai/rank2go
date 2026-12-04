import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import NavBar from './components/Navbar';
import CategoryPage from './components/pages/CategoryPage';
import ServicesPage from './components/pages/ServicesPage';
import OffersPage from './components/pages/OffersPage';
import NotFoundPage from './components/pages/NotFoundPage';
import LoginPage from './components/pages/LoginPage';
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
import ClassCounterTestPage from './components/deneysel/pages/ClassCounterTestPage';
import ReduxTestPage from './components/deneysel/pages/ReduxTestPage';
import AdminPage from './components/pages/AdminPage';
import AdminServerButtonsPage from './components/pages/AdminServerButtonsPage';
import AdminUsersOffersPage from './components/pages/AdminUsersOffersPage';
import AccountPage, { AccountProfilePage } from './components/pages/AccountPage';
import AccountUserSettingsPage from './components/pages/AccountUserSettingsPage';
import AccountActionPage from './components/pages/AccountActionPage';
import ForgotPasswordPage from './components/pages/ForgotPasswordPage';
import accountStyle from './styles/Account.module.css';
import { fetchUser,clearUser } from './store/features/user/userSlice';
import { useDispatch,useSelector } from 'react-redux';
import { AppDispatch,RootState } from './store/store'
import { ToastContainer } from "react-toastify"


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

  const countRevision = useRef(0);
  const invalidateMessageCount = useCallback(() => { countRevision.current++; }, []);
  const setSocketMessageCount = useCallback(async () => {
    const revision = ++countRevision.current;
    if (!user?._id) return;
    try {
      const conversations = await chat_api.fetchAllConversations();
      if (revision !== countRevision.current) return;
      setMessageLenght(conversations.reduce((total, conversation) => total + conversation.messages.filter(
        message => message.receiverId._id === user._id && !message.seenByReceiver
      ).length, 0));
    } catch (error) {
      console.error("Unread message count could not be refreshed", error);
    }
  }, [user?._id]);

  useEffect(()=>{
    dispatch(fetchUser())
  },[dispatch])

  useEffect(() => {
    const expired = () => { dispatch(clearUser()); };
    window.addEventListener("rank2go:session-expired", expired);
    return () => window.removeEventListener("rank2go:session-expired", expired);
  }, [dispatch]);

  useEffect(() => {
    setMessageLenght(0);
    void setSocketMessageCount();
    return invalidateMessageCount;
  }, [setSocketMessageCount, invalidateMessageCount]);

  const [socket,setSocket] = useState<any>()

  useEffect(() => {
   if(user) {
     const newSocket =  connectSocket(user._id.toString()); // burada await ile socket nesnesini alıyoruz
     setSocket(newSocket)
    
     newSocket.on("connect", () => {
    console.log("Sunucuya bağlandık! ID:", newSocket.id)
    void setSocketMessageCount();
    // setUserOnline()  //setUserOffline backend server.ts de olduğu için bunu da oraya taşıdım
  });
  
  newSocket.on("newMessageNotification", setSocketMessageCount);
  newSocket.on("accountUpdated", () => { void dispatch(fetchUser()); });
  newSocket.on("accountSecurityChanged", () => { dispatch(clearUser()); });
  newSocket.on("socketSetSeenByReceiverTrue", setSocketMessageCount);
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
    newSocket.off("newMessageNotification", setSocketMessageCount);
    newSocket.off("socketSetSeenByReceiverTrue", setSocketMessageCount);
  }
}
// eslint-disable-next-line react-hooks/exhaustive-deps
}, [user?._id, setSocketMessageCount]);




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

          {user && !user.emailVerified && <div className={accountStyle.banner} role="status">
            Verify your email to create offers, buy and send messages. <Link to="/account/user-settings">Verify email</Link>
          </div>}

          <Routes>
            <Route path='/' element={<HomePage/>}/>
            <Route path='/login' element={user
                                          ?<NotFoundPage />
                                          :<LoginPage
                                          onLoginSuccess={()=>dispatch(fetchUser()).unwrap()}
                                          onSignupSuccessfull={()=>dispatch(fetchUser()).unwrap()}
                                          />}
                                          />
            <Route path='/forgot-password' element={<ForgotPasswordPage/>}/>
            <Route path='/account/action' element={<AccountActionPage/>}/>
            <Route path='/account' element={<AccountPage/>}>
              <Route index element={<Navigate to="profile" replace/>}/>
              <Route path='profile' element={<AccountProfilePage/>}/>
              <Route path='user-settings' element={<AccountUserSettingsPage/>}/>
            </Route>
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

            <Route path='/admin' element={<AdminPage/>}>
              <Route index element={<Navigate to="server-buttons" replace/>}/>
              <Route path='server-buttons' element={<AdminServerButtonsPage/>}/>
              <Route path='users-offers' element={<AdminUsersOffersPage/>}/>
            </Route>
            <Route path='/egem/admin' element={<Navigate to="/admin/server-buttons" replace/>}/>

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
