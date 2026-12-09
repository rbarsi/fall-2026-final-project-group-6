import { useEffect, useState } from "react";
import { Routes, Route, Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { getCurrentUser, logout, type User } from "./auth";
import { AuthForms } from "./AuthForms";
import { ProfilePage } from "./Profile";
import ListingForm from './Components/listingForm';
import { ListingDetail  } from "./ListingDetail";
import { Home } from './Home';
import { ListingSearch } from "./ListingSearch";
import { MyListings } from './MyListings';



export function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [checkingLogin, setCheckingLogin] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Check who is logged in whenever the page changes
  useEffect(() => {
    getCurrentUser()
      .then((user) => setCurrentUser(user))
      .catch(() => setCurrentUser(null))
      .finally(() => setCheckingLogin(false));
  }, [location.pathname]);

  // Close the phone menu after moving to another page
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      setCurrentUser(null);
      navigate("/");
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <Link to="/" className="brand">
            <img src="/All-in-C.png" alt="" className="brand-icon"/>
          <span>Campus Lost and Found</span>
        </Link>

          <button
            type="button"
            className="nav-toggle"
            aria-expanded={menuOpen}
            aria-controls="site-nav"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>

          <nav id="site-nav" className={menuOpen ? "site-nav open" : "site-nav"}>
            <NavLink to="/" end>Browse</NavLink>
            <NavLink to="/search">Search Listings</NavLink>
            <NavLink to="/my-listings">My Listings</NavLink>
            <NavLink to="/create" className="nav-post">+ Post an Item!</NavLink>

            {currentUser ? (
              <>
                <NavLink to="/profile" className="nav-user">{currentUser.name}</NavLink>
                <button type="button" className="button-secondary" onClick={() => void handleLogout()}>
                  Log Out
                </button>
              </>
            ) : (
              <NavLink to="/login" state={{ from: location.pathname }}>Log In</NavLink>
            )}
          </nav>
        </div>
      </header>

      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/listings/:id" element={<ListingDetail currentUser={currentUser} />} />
          <Route path="/create" element={<ListingForm />} />
          <Route path="/search" element={<ListingSearch />} />
          <Route path="/my-listings" element={<MyListings />} />
          <Route path="/login" element={<AuthForms onLogin={setCurrentUser} />} />
          <Route path="/profile" element={<ProfilePage user={currentUser} checkingLogin={checkingLogin} onUserChange={setCurrentUser} />} />
        </Routes>
      </main>
    </>
  );
}
export default App;
