/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence } from 'motion/react';
import { 
  Menu, X, Search, Brain, HeartPulse, Sparkles, Baby, 
  ArrowUpRight, ShieldCheck, Users, Award, Play, Send,
  Phone, MessageCircle, Calendar, FileText,
  ArrowUp, CheckCircle2, RefreshCw, LogOut, LogIn, Lock, Settings
} from 'lucide-react';
import { useState, useEffect, FormEvent } from 'react';
import { auth, signInWithGoogle, logout, db, handleFirestoreError, OperationType } from './lib/firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { 
  collection, 
  addDoc, 
  serverTimestamp, 
  getDocs, 
  onSnapshot, 
  query, 
  orderBy, 
  updateDoc, 
  doc, 
  deleteDoc,
  getDocFromServer
} from 'firebase/firestore';

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.8, ease: "easeOut" }
};

const staggerContainer = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const staggerItem = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 }
};

const generateGoogleCalendarUrl = (timeSlot: string) => {
  const baseUrl = "https://calendar.google.com/calendar/render?action=TEMPLATE";
  const title = encodeURIComponent("Residential Inquiry - UMED Mental Hospital");
  const details = encodeURIComponent("Inquiry for long-term residential care at Umed Mental Hospital & Psychiatric Rehabilitation Centre. Our care team will reach out to you shortly.");
  
  // Map time slots to generic hours
  let startTime = "090000";
  let endTime = "100000";
  
  if (timeSlot.includes("Afternoon")) {
    startTime = "140000";
    endTime = "150000";
  } else if (timeSlot.includes("Evening")) {
    startTime = "180000";
    endTime = "190000";
  }

  // Set for tomorrow
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dateStr = tomorrow.toISOString().split('T')[0].replace(/-/g, '');
  
  return `${baseUrl}&text=${title}&details=${details}&dates=${dateStr}T${startTime}/${dateStr}T${endTime}`;
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [bookings, setBookings] = useState<any[]>([]);
  const [residents, setResidents] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [adminActiveTab, setAdminActiveTab] = useState<'dashboard' | 'bookings' | 'residents' | 'activities'>('dashboard');

  const [searchQuery, setSearchQuery] = useState('');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [inquiryText, setInquiryText] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState(false);
  const [selectedTime, setSelectedTime] = useState('Morning (10:00 - 12:00)');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [notification, setNotification] = useState<{ message: string, type: 'success' | 'error' } | null>(null);

  const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  };

  useEffect(() => {
    // Auth Listener
    const unsubscribeAuth = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        // Simple admin check based on email (hardcoded as per request/security spec)
        // In real app, check 'admins' collection too
        setIsAdmin(u.email === 'ujawal4852@gmail.com');
      } else {
        setIsAdmin(false);
      }
      setIsAuthLoading(false);
    });

    // Test Connection
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if(error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration.");
        }
      }
    };
    testConnection();

    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    // Fetch Bookings if admin
    if (isAdmin) {
      const qB = query(collection(db, 'bookings'), orderBy('createdAt', 'desc'));
      const unsubscribeBookings = onSnapshot(qB, (snapshot) => {
        setBookings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      }, (err) => handleFirestoreError(err, OperationType.GET, 'bookings'));

      const qR = query(collection(db, 'residents'), orderBy('admissionDate', 'desc'));
      const unsubscribeResidents = onSnapshot(qR, (snapshot) => {
        setResidents(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      }, (err) => handleFirestoreError(err, OperationType.GET, 'residents'));

      const qA = query(collection(db, 'activities'), orderBy('date', 'desc'));
      const unsubscribeActivities = onSnapshot(qA, (snapshot) => {
        setActivities(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      }, (err) => handleFirestoreError(err, OperationType.GET, 'activities'));

      return () => {
        unsubscribeBookings();
        unsubscribeResidents();
        unsubscribeActivities();
      };
    }
  }, [isAdmin]);

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 500);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithGoogle();
      showNotification('Successfully signed in with Google', 'success');
    } catch (error: any) {
      if (error.code === 'auth/popup-blocked') {
        showNotification('Popup blocked! Please allow popups or open in a new tab.', 'error');
      } else if (error.code === 'auth/popup-closed-by-user') {
        showNotification('Login cancelled.', 'error');
      } else {
        showNotification('Login failed. Try opening in a new tab.', 'error');
      }
    }
  };

  const handleBookingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const formData = new FormData(e.currentTarget as HTMLFormElement);
    const name = formData.get('name') as string;
    const phone = formData.get('phone') as string;
    const preferredTime = formData.get('preferredTime') as string;

    try {
      await addDoc(collection(db, 'bookings'), {
        name,
        phone,
        preferredTime,
        status: 'pending',
        type: 'visit',
        createdAt: serverTimestamp()
      });
      setSelectedTime(preferredTime);
      setBookingSuccess(true);
      showNotification('Booking confirmed successfully!', 'success');
    } catch (err) {
      showNotification('Failed to confirm booking.', 'error');
      handleFirestoreError(err, OperationType.CREATE, 'bookings');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInquirySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!contactInfo || !inquiryText) return;
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, 'bookings'), {
        name: 'Inquiry User', // Or add a name field
        phone: contactInfo,
        message: inquiryText,
        status: 'pending',
        type: 'inquiry',
        createdAt: serverTimestamp()
      });
      showNotification('Help request received. Our team will contact you shortly.', 'success');
      setInquiryText('');
      setContactInfo('');
    } catch (err) {
      showNotification('Failed to send inquiry. Please try again.', 'error');
      handleFirestoreError(err, OperationType.CREATE, 'bookings');
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateBookingStatus = async (id: string, status: string) => {
    try {
      await updateDoc(doc(db, 'bookings', id), { status });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${id}`);
    }
  };

  const deleteBooking = async (id: string) => {
    if (!confirm('Are you sure you want to delete this booking?')) return;
    try {
      await deleteDoc(doc(db, 'bookings', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bookings/${id}`);
    }
  };

  const addResident = async () => {
    const name = prompt('Resident Name:');
    if (!name) return;
    try {
      await addDoc(collection(db, 'residents'), {
        name,
        admissionDate: new Date().toISOString().split('T')[0],
        progressStage: 'detox',
        status: 'active'
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'residents');
    }
  };

  const addActivity = async () => {
    const type = prompt('Activity Type (yoga/meditation/counseling/medical_checkup):');
    const notes = prompt('Notes:');
    if (!type || !notes) return;
    try {
      await addDoc(collection(db, 'activities'), {
        date: new Date().toISOString().split('T')[0],
        activityType: type,
        notes,
        conductedBy: 'Center Admin'
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'activities');
    }
  };

  const handleAddToCalendar = () => {
    const googleUrl = generateGoogleCalendarUrl(selectedTime);
    window.open(googleUrl, '_blank');
  };

  const handleDownloadIcs = () => {
    const title = "Residential Inquiry - UMED Mental Hospital";
    const details = "Inquiry for long-term residential care at Umed Mental Hospital & Psychiatric Rehabilitation Centre. Our care team will reach out to you shortly.";
    
    let startTime = "090000";
    let endTime = "100000";
    
    if (selectedTime.includes("Afternoon")) {
      startTime = "140000";
      endTime = "150000";
    } else if (selectedTime.includes("Evening")) {
      startTime = "180000";
      endTime = "190000";
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dateStr = tomorrow.toISOString().split('T')[0].replace(/-/g, '');
    
    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "BEGIN:VEVENT",
      `DTSTART:${dateStr}T${startTime}Z`,
      `DTEND:${dateStr}T${endTime}Z`,
      `SUMMARY:${title}`,
      `DESCRIPTION:${details}`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.setAttribute('download', 'appointment.ics');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const trustBadges = [
    {
      icon: ShieldCheck,
      title: "Transparent Care",
      description: "Direct updates on recovery progress provided regularly to family members."
    },
    {
      icon: HeartPulse,
      title: "Zero-Abuse Policy",
      description: "A strict, compassionate approach ensuring patient safety and absolute dignity."
    },
    {
      icon: Users,
      title: "Family Counseling",
      description: "Healing the entire family unit to create a supportive environment for long-term recovery."
    }
  ];

  const roadmap = [
    {
      step: "01",
      title: "Safe Detox",
      description: "Clinically monitored detoxification to ensure safety and comfort during the initial phase.",
      icon: HeartPulse
    },
    {
      step: "02",
      title: "Spiritual Healing",
      description: "Integration of Yoga and Meditation to restore mental peace and inner balance.",
      icon: Sparkles
    },
    {
      step: "03",
      title: "Behavioral Change",
      description: "Cognitive restructuring and behavioral therapy to build new, healthy lifestyles.",
      icon: Brain
    },
    {
      step: "04",
      title: "Social Stability",
      description: "Structured aftercare and social reintegration training for long-term sobriety.",
      icon: Users
    }
  ];

  const whyChooseUs = [
    {
      title: "TRANSPARENT CARE",
      icon: ShieldCheck,
      description: "Unlike others, we keep families updated on every milestone of the recovery journey."
    },
    {
      title: "ZERO-ABUSE POLICY",
      icon: HeartPulse,
      description: "A strict, compassionate approach that prioritizes patient safety and human dignity above all."
    },
    {
      title: "RELAPSE PREVENTION",
      icon: RefreshCw,
      description: "We don't just detox; we teach life skills and coping mechanisms for lifelong sobriety."
    },
    {
      title: "AFTERCARE SUPPORT",
      icon: Sparkles,
      description: "Our relationship doesn't end at discharge. We provide continuous support for reintegration."
    }
  ];

  const doctors = [
    { name: "Dr. N.S. Chandran", role: "Medical Director & Sr. Psychiatrist", status: "Visiting", statusColor: "emerald", img: "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&q=80&w=400&h=400" },
    { name: "Clinical Team", role: "Specialist Psychologists", status: "Active", statusColor: "emerald", img: "https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&q=80&w=400&h=400" },
    { name: "Rehab Experts", role: "Occupational Therapists", status: "On-Call", statusColor: "amber", img: "https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=400&h=400" }
  ];

  return (
    <div className="min-h-screen bg-pure-white selection:bg-trust-blue/20 selection:text-trust-blue">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-pure-white/70 backdrop-blur-md border-b border-trust-blue/10">
        <div className="max-w-7xl mx-auto px-6 lg:px-12">
          <div className="flex justify-between items-center h-24">
            {/* Logo */}
            <div className="flex-shrink-0">
              <a 
                href="/" 
                className="font-serif text-lg md:text-xl tracking-tight font-extrabold text-trust-blue transition-opacity hover:opacity-70 flex flex-col"
                id="site-logo"
              >
                <span>ADHYATM NIWAS</span>
                <span className="text-[8px] tracking-[0.4em] uppercase font-sans text-slate -mt-1">Vyasanmukti Kendra</span>
              </a>
            </div>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center space-x-10">
              <button 
                onClick={() => setActiveModal('doctors')}
                className="font-sans text-sm font-medium text-slate hover:text-trust-blue transition-colors tracking-wide"
              >
                Philosophy
              </button>
              {isAdmin && (
                <button 
                  onClick={() => setActiveModal('admin')}
                  className="flex items-center space-x-2 font-sans text-sm font-bold text-trust-blue animate-pulse"
                >
                  <Lock size={16} />
                  <span>Admin Dashboard</span>
                </button>
              )}
              {!user ? (
                <button 
                  onClick={handleLogin}
                  className="flex items-center space-x-2 font-sans text-sm font-medium text-slate hover:text-trust-blue transition-colors tracking-wide"
                >
                  <LogIn size={16} />
                  <span>Login</span>
                </button>
              ) : (
                <button 
                  onClick={async () => { await logout(); showNotification('Signed out successfully'); }}
                  className="flex items-center space-x-2 font-sans text-sm font-medium text-slate hover:text-trust-blue transition-colors tracking-wide"
                >
                  <LogOut size={16} />
                  <span>Logout</span>
                </button>
              )}
              <a 
                href="#booking"
                className="border-2 border-trust-blue text-trust-blue px-6 py-2.5 rounded-full font-sans text-sm font-bold tracking-wide hover:bg-trust-blue hover:text-white transition-all active:scale-95"
              >
                Request Call Back
              </a>
            </div>

            {/* Mobile menu button */}
            <div className="md:hidden">
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="p-2 text-gray-600 hover:text-terracotta"
              >
                {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation */}
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="md:hidden bg-white border-t border-gray-100 px-6 py-8 space-y-4 shadow-xl"
            >
              <button 
                onClick={() => { setActiveModal('doctors'); setIsMenuOpen(false); }}
                className="block w-full text-left font-sans text-lg font-medium text-gray-600"
              >
                Our Doctors
              </button>
              <button 
                onClick={() => { setActiveModal('specialities'); setIsMenuOpen(false); }}
                className="block w-full text-left font-sans text-lg font-medium text-gray-600"
              >
                Specialities
              </button>
              <a href="#reports" onClick={() => setIsMenuOpen(false)} className="block font-sans text-lg font-medium text-gray-600">Patient Portal</a>
              <a href="#booking" onClick={() => setIsMenuOpen(false)} className="block w-full bg-sage text-white px-8 py-4 rounded-full font-sans font-semibold text-center mt-6">
                Get Help Now
              </a>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* Modals System */}
      <AnimatePresence>
        {activeModal && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-12 overflow-y-auto"
          >
            {/* Glassmorphic Overlay */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-white/80 backdrop-blur-xl"
              onClick={() => setActiveModal(null)}
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-5xl bg-cloud/50 border border-white rounded-[48px] shadow-2xl p-8 md:p-16 max-h-[90vh] overflow-y-auto backdrop-blur-xl"
            >
              <button 
                onClick={() => setActiveModal(null)}
                className="absolute top-8 right-8 p-3 text-gray-400 hover:text-gray-900 transition-colors"
                id="modal-close"
              >
                <X size={32} />
              </button>

              {/* Specialities Modal Content */}
              {activeModal === 'specialities' && (
                <motion.div 
                  variants={staggerContainer}
                  initial="initial"
                  animate="animate"
                  className="space-y-12"
                >
                  <motion.div variants={staggerItem} className="text-center md:text-left">
                    <span className="text-trust-blue font-bold tracking-widest text-xs uppercase mb-4 block">Trust & Transparency</span>
                    <h2 className="text-4xl md:text-6xl font-serif font-light text-gray-900 leading-tight">Reasons to choose <br className="hidden md:block" /> Adhyatm Niwas.</h2>
                  </motion.div>
                  
                  <motion.div variants={staggerItem} className="grid grid-cols-1 md:grid-cols-2 gap-12">
                    {whyChooseUs.map((item, idx) => (
                      <div key={idx} className="space-y-4">
                        <div className="w-12 h-12 bg-trust-blue/10 rounded-2xl flex items-center justify-center text-trust-blue">
                          <item.icon size={24} strokeWidth={1.5} />
                        </div>
                        <h3 className="font-serif text-2xl text-gray-900">{item.title}</h3>
                        <p className="font-sans text-slate leading-relaxed">{item.description}</p>
                      </div>
                    ))}
                  </motion.div>

                  <motion.div variants={staggerItem} className="pt-8 flex flex-col md:flex-row items-center gap-8 border-t border-trust-blue/10">
                    <p className="font-sans text-sm text-slate italic">"We heal together, ensuring a fresh start for every life we touch."</p>
                    <button 
                      onClick={() => { setActiveModal(null); window.location.href="#booking"; }}
                      className="bg-trust-blue text-white px-10 py-4 rounded-full font-sans font-bold tracking-wide shadow-lg shadow-trust-blue/10 hover:scale-105 transition-all hover:shadow-[0_0_20px_rgba(2,132,199,0.4)]"
                    >
                      Request Help
                    </button>
                  </motion.div>
                </motion.div>
              )}

              {/* Doctors Modal Content */}
              {activeModal === 'doctors' && (
                <motion.div 
                  variants={staggerContainer}
                  initial="initial"
                  animate="animate"
                  className="space-y-12"
                >
                  <motion.div variants={staggerItem} className="text-center md:text-left">
                    <span className="text-terracotta font-bold tracking-widest text-xs uppercase mb-4 block">Medical Leadership</span>
                    <h2 className="text-4xl md:text-6xl font-serif font-light text-gray-900 leading-tight">Expert care from <br className="hidden md:block" /> Dr. N.S. Chandran & Team.</h2>
                  </motion.div>

                  <motion.div variants={staggerItem} className="grid grid-cols-1 md:grid-cols-3 gap-12">
                    {doctors.map((doc, idx) => (
                      <div key={idx} className="space-y-6">
                        <div className="relative group overflow-hidden rounded-3xl aspect-square">
                          <img src={doc.img} alt={doc.name} className="w-full h-full object-cover grayscale transition-all duration-700 group-hover:grayscale-0 group-hover:scale-105" />
                          <div className="absolute top-4 left-4">
                            <span className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-white/90 backdrop-blur-sm text-[10px] font-bold uppercase tracking-widest ${doc.statusColor === 'emerald' ? 'text-emerald-500' : 'text-amber-500'}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${doc.statusColor === 'emerald' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                              <span>{doc.status}</span>
                            </span>
                          </div>
                        </div>
                        <div className="space-y-2">
                          <h3 className="font-serif text-2xl text-gray-900">{doc.name}</h3>
                          <p className="font-sans text-sm text-terracotta font-semibold uppercase tracking-widest">{doc.role}</p>
                          <p className="font-sans text-sm text-gray-400">Expertise in long-term psychiatric rehabilitation and mental wellness.</p>
                        </div>
                      </div>
                    ))}
                  </motion.div>

                  <motion.div variants={staggerItem} className="border-t border-terracotta/10 pt-8 text-center md:text-left">
                    <button className="text-gray-900 font-sans font-bold border-b-2 border-gray-900 pb-1 hover:text-terracotta hover:border-terracotta transition-all">
                      View Clinical Credentials
                    </button>
                  </motion.div>
                </motion.div>
              )}

              {/* Admin Modal Content */}
              {activeModal === 'admin' && isAdmin && (
                <motion.div 
                  variants={staggerContainer}
                  initial="initial"
                  animate="animate"
                  className="space-y-12"
                >
                  <motion.div variants={staggerItem} className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                    <div className="text-left space-y-2">
                      <span className="text-trust-blue font-bold tracking-widest text-xs uppercase block">Secure Access Only</span>
                      <h2 className="text-4xl md:text-5xl font-serif font-light text-gray-900">Admin Portal.</h2>
                    </div>
                    <div className="flex bg-cloud p-1 rounded-2xl">
                      {(['dashboard', 'bookings', 'residents', 'activities'] as const).map(tab => (
                        <button
                          key={tab}
                          onClick={() => setAdminActiveTab(tab as any)}
                          className={`px-6 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${adminActiveTab === tab ? 'bg-white text-trust-blue shadow-sm' : 'text-slate/50 hover:text-slate'}`}
                        >
                          {tab}
                        </button>
                      ))}
                    </div>
                  </motion.div>

                  <motion.div variants={staggerItem} className="min-h-[400px]">
                    {adminActiveTab === 'dashboard' && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                        <div className="bg-cloud p-8 rounded-[32px] border border-trust-blue/5">
                          <p className="text-[10px] font-bold text-slate/50 uppercase tracking-widest mb-4">Pending Inquiries</p>
                          <p className="text-5xl font-serif text-trust-blue">{bookings.filter(b => b.status === 'pending').length}</p>
                          <p className="text-xs text-slate mt-2 italic">Requires immediate attention</p>
                        </div>
                        <div className="bg-emerald-50 p-8 rounded-[32px] border border-emerald-100">
                          <p className="text-[10px] font-bold text-emerald-600/50 uppercase tracking-widest mb-4">Active Residents</p>
                          <p className="text-5xl font-serif text-emerald-600">{residents.filter(r => r.status === 'active').length}</p>
                          <p className="text-xs text-emerald-600/70 mt-2 italic">Healing in progress</p>
                        </div>
                        <div className="bg-amber-50 p-8 rounded-[32px] border border-amber-100">
                          <p className="text-[10px] font-bold text-amber-600/50 uppercase tracking-widest mb-4">Daily Activities</p>
                          <p className="text-5xl font-serif text-amber-600">{activities.filter(a => a.date === new Date().toISOString().split('T')[0]).length}</p>
                          <p className="text-xs text-amber-600/70 mt-2 italic">Logged for today</p>
                        </div>
                      </div>
                    )}

                    {adminActiveTab === 'bookings' && (
                      <table className="w-full text-left border-collapse min-w-[800px]">
                        <thead>
                          <tr className="border-b border-trust-blue/10">
                            <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Date</th>
                            <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Patient/Inquirer</th>
                            <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Phone</th>
                            <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Type</th>
                            <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Status</th>
                            <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bookings.map((booking) => (
                            <tr key={booking.id} className="border-b border-trust-blue/5 group hover:bg-trust-blue/5 transition-colors">
                              <td className="py-6 px-4 font-sans text-xs text-slate">
                                {booking.createdAt?.toDate ? booking.createdAt.toDate().toLocaleDateString() : 'Syncing...'}
                              </td>
                              <td className="py-6 px-4">
                                <p className="font-serif text-lg text-gray-900">{booking.name}</p>
                                <div className="space-y-1 mt-1">
                                  {booking.message && <p className="text-[10px] text-slate/70 italic max-w-xs leading-relaxed">{booking.message}</p>}
                                  {booking.preferredTime && (
                                    <p className="text-[10px] text-trust-blue font-bold tracking-widest uppercase flex items-center gap-1">
                                      <Calendar size={10} />
                                      {booking.preferredTime}
                                    </p>
                                  )}
                                </div>
                              </td>
                              <td className="py-6 px-4 font-sans text-sm text-slate">{booking.phone}</td>
                              <td className="py-6 px-4">
                                <span className={`px-3 py-1 rounded-full text-[8px] font-bold uppercase tracking-tighter ${booking.type === 'visit' ? 'bg-amber-100 text-amber-600' : 'bg-trust-blue/10 text-trust-blue'}`}>
                                  {booking.type}
                                </span>
                              </td>
                              <td className="py-6 px-4">
                                <select 
                                  value={booking.status}
                                  onChange={(e) => updateBookingStatus(booking.id, e.target.value)}
                                  className={`px-3 py-1.5 rounded-lg text-[10px] font-bold font-sans focus:outline-none transition-all cursor-pointer border border-transparent hover:border-trust-blue/20 ${
                                    booking.status === 'confirmed' ? 'bg-emerald-100 text-emerald-600' : 
                                    booking.status === 'cancelled' ? 'bg-red-100 text-red-600' : 
                                    'bg-cloud text-slate'
                                  }`}
                                >
                                  <option value="pending">PENDING</option>
                                  <option value="confirmed">CONFIRMED</option>
                                  <option value="completed">COMPLETED</option>
                                  <option value="cancelled">CANCELLED</option>
                                </select>
                              </td>
                              <td className="py-6 px-4">
                                <button 
                                  onClick={() => deleteBooking(booking.id)}
                                  className="p-2 text-red-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all opacity-0 group-hover:opacity-100"
                                >
                                  <X size={18} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}

                    {adminActiveTab === 'residents' && (
                      <div className="space-y-6">
                        <div className="flex justify-start">
                          <button onClick={addResident} className="bg-trust-blue text-white px-6 py-2 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-trust-blue/10">+ Admission</button>
                        </div>
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-trust-blue/10">
                              <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Admission Date</th>
                              <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Resident Name</th>
                              <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Stage</th>
                              <th className="pb-4 px-4 font-sans text-[10px] font-bold uppercase tracking-widest text-slate/50">Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {residents.map((r) => (
                              <tr key={r.id} className="border-b border-trust-blue/5">
                                <td className="py-4 px-4 text-xs text-slate">{r.admissionDate}</td>
                                <td className="py-4 px-4 font-serif text-lg">{r.name}</td>
                                <td className="py-4 px-4">
                                  <select 
                                    className="px-2 py-1 bg-cloud text-trust-blue rounded text-[8px] font-bold uppercase tracking-widest focus:outline-none border-none cursor-pointer"
                                    value={r.progressStage}
                                    onChange={(e) => updateDoc(doc(db, 'residents', r.id), { progressStage: e.target.value })}
                                  >
                                    <option value="detox">DETOX</option>
                                    <option value="healing">HEALING</option>
                                    <option value="restructuring">RESTRUCTURING</option>
                                    <option value="reintegration">REINTEGRATION</option>
                                  </select>
                                </td>
                                <td className="py-4 px-4">
                                  <button 
                                    onClick={() => updateDoc(doc(db, 'residents', r.id), { status: r.status === 'active' ? 'discharged' : 'active' })}
                                    className={`px-2 py-1 rounded text-[8px] font-bold uppercase tracking-widest transition-all ${r.status === 'active' ? 'bg-emerald-50 text-emerald-600 hover:bg-red-50 hover:text-red-600' : 'bg-gray-100 text-gray-500 hover:bg-emerald-50 hover:text-emerald-600'}`}
                                  >
                                    {r.status}
                                  </button>
                                </td>
                                <td className="py-4 px-4">
                                  <button onClick={() => deleteDoc(doc(db, 'residents', r.id))} className="text-red-300 hover:text-red-500">
                                    <X size={14} />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {adminActiveTab === 'activities' && (
                      <div className="space-y-6">
                        <div className="flex justify-start">
                          <button onClick={addActivity} className="bg-trust-blue text-white px-6 py-2 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-trust-blue/10">+ Add Log</button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {activities.map((a) => (
                            <div key={a.id} className="p-6 bg-cloud rounded-3xl space-y-3">
                              <div className="flex justify-between items-center">
                                <span className="text-[10px] font-bold text-slate/50 uppercase tracking-widest">{a.date}</span>
                                <span className="px-2 py-1 bg-white text-trust-blue rounded text-[8px] font-bold uppercase tracking-widest">{a.activityType}</span>
                              </div>
                              <p className="font-sans text-sm text-slate">{a.notes}</p>
                              <p className="text-[10px] text-slate/30 font-bold uppercase tracking-widest">BY: {a.conductedBy}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.div>
                </motion.div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="pt-24">
        {/* Hero Section */}
        <section id="hero" className="px-4 py-12 md:px-12 md:py-12">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="w-full relative overflow-hidden rounded-[48px] bg-gradient-to-br from-navy/5 via-white to-cloud shadow-sm border border-gray-100"
            id="hero-card"
          >
            <div className="max-w-7xl mx-auto px-6 py-20 md:px-12 lg:px-20 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
              <div className="text-left space-y-8">
                <motion.div 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 }}
                  className="inline-flex items-center space-x-2 text-trust-blue font-sans text-xs font-bold tracking-widest uppercase bg-calming-sage/10 backdrop-blur-sm px-4 py-2 rounded-full border border-calming-sage/20"
                >
                  <ShieldCheck size={14} className="text-trust-blue" />
                  <span>🛡️ ISO Certified Vyasanmukti Kendra</span>
                </motion.div>
                
                <motion.h1 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.3, duration: 1 }}
                  className="text-5xl md:text-[64px] leading-[1.05] font-serif font-light text-gray-900"
                >
                  Compassionate <br /><span className="italic text-trust-blue">De-Addiction</span> & Lifestyle Recovery.
                </motion.h1>
                
                <motion.p 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.5, duration: 1 }}
                  className="font-sans text-lg text-slate max-w-xl leading-relaxed"
                >
                  <span className="font-bold text-trust-blue uppercase text-xs tracking-widest block mb-2">100% Confidential • Zero Stigma • Expert Care</span>
                  We provide a safe, home-like environment to help your loved ones break free from addiction and reclaim their life with dignity.
                </motion.p>

                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7 }}
                  className="flex flex-wrap gap-4"
                >
                  <a href="#booking" className="bg-trust-blue text-white px-10 py-5 rounded-full font-sans font-bold tracking-wide shadow-xl shadow-trust-blue/20 hover:scale-105 transition-all active:scale-95 hover:shadow-[0_0_20px_rgba(2,132,199,0.4)]">
                    Request Confidential Help
                  </a>
                  <a href="#gallery" className="bg-white text-gray-900 border border-gray-100 px-10 py-5 rounded-full font-sans font-bold tracking-wide hover:bg-gray-50 transition-all flex items-center space-x-2 shadow-sm">
                    <Play size={18} className="text-trust-blue" />
                    <span>View Our Facility</span>
                  </a>
                </motion.div>
              </div>

              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.4, duration: 1.2 }}
                className="relative p-4 hidden lg:block"
              >
                <motion.div 
                  animate={{ y: [0, -20, 0] }}
                  transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                  className="relative z-10 overflow-hidden rounded-[64px] shadow-2xl border-8 border-white/50"
                >
                  <img 
                    src="https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&q=80&w=2000" 
                    alt="UMED Rehabilitation Center" 
                    className="w-full h-[550px] object-cover grayscale-[0.1]"
                    referrerPolicy="no-referrer"
                  />
                </motion.div>
                <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-terracotta/10 rounded-full blur-3xl -z-10" />
                <div className="absolute -top-10 -right-10 w-60 h-60 bg-terracotta/5 rounded-full blur-3xl -z-10" />
              </motion.div>
            </div>
          </motion.div>
        </section>

        {/* Recovery Roadmap section */}
        <section className="bg-soft-gray py-24 px-6 lg:px-12 overflow-hidden">
          <motion.div {...fadeInUp} className="max-w-7xl mx-auto">
            <div className="text-center mb-20 space-y-4">
              <span className="font-sans text-xs font-bold tracking-[0.3em] text-calming-sage uppercase block">The Journey Back</span>
              <h2 className="text-4xl md:text-5xl font-serif font-light text-gray-900">Our Recovery <span className="italic text-trust-blue">Roadmap.</span></h2>
              <p className="font-sans text-slate max-w-2xl mx-auto">A structured, four-phase path designed to address physical dependency, mental health, and social stability.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
              {roadmap.map((step, idx) => (
                <motion.div 
                  key={idx}
                  initial={{ opacity: 0, scale: 0.9 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.15 }}
                  className="relative group p-10 bg-pure-white rounded-[40px] border border-slate/5 shadow-sm hover:shadow-xl hover:shadow-trust-blue/5 transition-all"
                >
                  <div className="absolute top-6 right-8 text-6xl font-serif font-bold text-slate/5 group-hover:text-trust-blue/10 transition-colors">
                    {step.step}
                  </div>
                  <div className="w-16 h-16 bg-trust-blue/5 rounded-2xl flex items-center justify-center text-trust-blue mb-8 group-hover:bg-trust-blue group-hover:text-white transition-all">
                    <step.icon size={28} />
                  </div>
                  <h3 className="font-serif text-2xl text-gray-900 mb-4">{step.title}</h3>
                  <p className="font-sans text-sm text-slate leading-relaxed">{step.description}</p>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </section>

        {/* Why Choose Us Grid */}
        <section className="bg-pure-white py-24 px-6 lg:px-12" id="whyChooseUs">
          <motion.div {...fadeInUp} className="max-w-7xl mx-auto">
            {/* Section Heading */}
            <div className="text-center mb-24">
              <h2 className="text-4xl md:text-[48px] font-serif font-light text-gray-900 mb-12">
                Defeating addiction through <span className="italic text-trust-blue">Transparent Care.</span>
              </h2>
            </div>

            {/* Transition Activity Feed (Public) */}
            <div className="mb-24">
              <div className="flex flex-col md:flex-row justify-between items-end mb-12 gap-4">
                <div className="space-y-4">
                  <span className="font-sans text-xs font-bold tracking-[0.3em] text-calming-sage uppercase block">Center Timeline</span>
                  <h3 className="text-3xl font-serif font-light text-gray-900">Live Healing <span className="italic text-trust-blue">Updates.</span></h3>
                </div>
                <p className="font-sans text-sm text-slate max-w-sm">We maintain a transparent record of daily activities to show families the progress at our facility.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {activities.slice(0, 4).map((activity, idx) => (
                  <motion.div 
                    key={idx}
                    initial={{ opacity: 0, x: -10 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.1 }}
                    className="bg-cloud p-6 rounded-[32px] border border-trust-blue/5"
                  >
                    <div className="flex items-center space-x-2 text-[8px] font-bold text-trust-blue uppercase tracking-widest mb-3">
                      <Calendar size={10} />
                      <span>{activity.date}</span>
                    </div>
                    <span className="px-2 py-1 bg-white text-emerald-600 rounded text-[7px] font-bold uppercase tracking-widest inline-block mb-3 border border-emerald-100 italic">
                      {activity.activityType}
                    </span>
                    <p className="font-sans text-xs text-slate leading-relaxed border-t border-slate/5 pt-3">
                      {activity.notes.length > 80 ? activity.notes.substring(0, 80) + '...' : activity.notes}
                    </p>
                  </motion.div>
                ))}
                {activities.length === 0 && (
                  <div className="col-span-1 md:col-span-4 bg-cloud border border-dashed border-slate/20 p-12 rounded-[40px] text-center">
                    <p className="font-sans text-xs text-slate/50 italic">Updates are being synced from the healing center...</p>
                  </div>
                )}
              </div>
            </div>

            {/* Speciality Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-0">
              {whyChooseUs.map((item, index) => (
                <motion.div 
                  key={index}
                  whileHover={{ y: -10 }}
                  className="group p-8 md:p-12 border-b border-trust-blue/5 flex flex-col items-start transition-all hover:bg-cloud hover:shadow-[0_20px_40px_rgba(2,132,199,0.05)]"
                >
                  {/* Icon */}
                  <div className="mb-8 p-6 bg-trust-blue/5 rounded-full inline-block group-hover:bg-trust-blue transition-colors duration-500">
                    <item.icon size={32} strokeWidth={1} className="text-trust-blue group-hover:text-white transition-colors duration-500" />
                  </div>
                  
                  <h3 className="font-sans text-xs font-bold tracking-[0.2em] text-slate/50 mb-4 group-hover:text-trust-blue transition-colors text-left uppercase">
                    {item.title}
                  </h3>
                  
                  <p className="font-sans text-sm text-slate mb-8 leading-relaxed text-left">
                    {item.description}
                  </p>
                  
                  <a 
                    href="#booking"
                    className="mt-auto flex items-center space-x-2 font-sans text-sm font-semibold text-gray-900 group-hover:text-trust-blue transition-colors"
                  >
                    <span>Our Approach</span>
                    <ArrowUpRight size={16} className="opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all" />
                  </a>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </section>

        {/* Peace of Mind Badges */}
        <section className="bg-pure-white py-24 px-6 lg:px-12 border-y border-trust-blue/10">
          <div className="max-w-7xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-12 text-center">
              {trustBadges.map((badge, index) => (
                <motion.div 
                  key={index}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.1 }}
                  className="space-y-4"
                >
                  <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-cloud shadow-sm border border-trust-blue/10 mb-2">
                    <badge.icon size={28} className="text-trust-blue" strokeWidth={1.5} />
                  </div>
                  <h4 className="font-serif text-xl text-gray-900">{badge.title}</h4>
                  <p className="font-sans text-sm text-slate max-w-xs mx-auto">{badge.description}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* Healing Spaces Gallery */}
        <section id="gallery" className="py-24 px-6 lg:px-12 bg-pure-white">
          <motion.div {...fadeInUp} className="max-w-7xl mx-auto">
            <div className="text-center mb-16">
              <span className="font-sans text-xs font-bold tracking-[0.2em] text-trust-blue uppercase block mb-4">Our Environment</span>
              <h2 className="text-4xl md:text-5xl font-serif font-light text-gray-900">Hygienic & <span className="italic text-trust-blue">Safe Living.</span></h2>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[
                { title: "Residential Quarters", img: "https://images.unsplash.com/photo-1596436889106-be35e843f974?auto=format&fit=crop&q=80&w=800", desc: "Clean, peaceful, and hygienic living spaces for comfortable recovery." },
                { title: "Meditation Hall", img: "https://images.unsplash.com/photo-1519494140681-8917dad1a95a?auto=format&fit=crop&q=80&w=800", desc: "Dedicated space for daily Yoga and spiritual healing sessions." },
                { title: "Organic Kitchen", img: "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&q=80&w=800", desc: "Nutritious and balanced meals prepared with care for physical health." }
              ].map((item, idx) => (
                <motion.div 
                  key={idx}
                  whileHover={{ y: -8 }}
                  className="group relative overflow-hidden rounded-[32px] aspect-[4/5] shadow-lg border border-trust-blue/10"
                >
                  <img 
                    src={item.img} 
                    alt={item.title} 
                    className="w-full h-full object-cover grayscale transition-all duration-700 group-hover:grayscale-0 group-hover:scale-110" 
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-gray-900/80 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity" />
                  <div className="absolute bottom-0 left-0 right-0 p-8 transform translate-y-4 group-hover:translate-y-0 transition-transform duration-500">
                    <h3 className="font-serif text-2xl text-white mb-2">{item.title}</h3>
                    <p className="font-sans text-sm text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity duration-500 line-clamp-2">{item.desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </section>

        {/* Facility Showcase */}
        <section className="py-24 px-6 lg:px-12 bg-pure-white">
          <motion.div {...fadeInUp} className="max-w-7xl mx-auto flex flex-col md:flex-row items-center gap-16 md:gap-24">
            <div className="flex-1 space-y-8">
              <span className="font-sans text-xs font-bold tracking-[0.2em] text-trust-blue uppercase">Residential Living</span>
              <h2 className="text-4xl md:text-5xl font-serif font-light text-gray-900 leading-tight">
                Designed for <span className="italic text-trust-blue">Complete Peace.</span>
              </h2>
              <p className="font-sans text-slate text-lg leading-relaxed">
                Adhyatm Niwas is built on the foundation of trust. Our facility in Sangli offers clean, hygienic, and peaceful residential quarters, ensuring that recovery happens in a home-like environment that respects patient dignity.
              </p>
              <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-cloud p-6 rounded-2xl border border-trust-blue/5">
                  <h4 className="font-sans font-bold text-gray-900 mb-2">Admission Status</h4>
                  <p className="font-sans text-sm text-slate italic">🟢 Admissions Open | 100% Privacy Guaranteed.</p>
                  <p className="text-[10px] uppercase tracking-widest text-trust-blue font-bold mt-4">Sangli, Maharashtra</p>
                </div>
                <button className="flex items-center space-x-3 text-gray-900 border-b border-gray-900 pb-1 hover:text-trust-blue hover:border-trust-blue transition-all group self-end h-fit">
                  <span className="font-sans font-semibold tracking-wide">Take A Tour</span>
                  <ArrowUpRight size={18} className="group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                </button>
              </div>
            </div>
            
            <div className="flex-1 w-full">
              <motion.div 
                whileHover={{ scale: 1.02 }}
                className="relative overflow-hidden rounded-[48px] shadow-2xl shadow-trust-blue/10 group cursor-pointer aspect-video md:aspect-[4/5]"
                id="facility-image"
              >
                <img 
                  src="https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&q=80&w=2070" 
                  alt="Adhyatm Niwas Facility"
                  className="w-full h-full object-cover grayscale-[0.2] transition-transform duration-700 group-hover:scale-105"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition-colors" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-16 h-16 md:w-20 md:h-20 bg-pure-white/90 backdrop-blur-sm rounded-full flex items-center justify-center text-trust-blue shadow-xl group-hover:bg-trust-blue group-hover:text-white transition-all transform group-hover:scale-110">
                    <Play size={24} className="ml-1" />
                  </div>
                </div>
              </motion.div>
            </div>
          </motion.div>
        </section>

        {/* Philosophy Section */}
        <section id="doctors" className="py-24 px-6 lg:px-12 bg-pure-white">
          <motion.div {...fadeInUp} className="max-w-7xl mx-auto text-center">
            <span className="font-sans text-xs font-bold tracking-[0.2em] text-trust-blue uppercase mb-4 block">Our Philosophy</span>
            <h2 className="text-4xl md:text-5xl font-serif font-light text-gray-900 mb-16">Healing the mind, <span className="italic text-trust-blue">body & spirit.</span></h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-16">
              {[
                { title: "Psychological Support", text: "Individualized therapy aimed at understanding the root cause of addiction.", icon: Brain },
                { title: "Spiritual Growth", text: "Daily yoga and meditation to rebuild inner strength and moral fiber.", icon: Sparkles },
                { title: "Family Integration", text: "Regular counseling to bridge the gap between residents and their loved ones.", icon: Users }
              ].map((item, i) => (
                <div key={i} className="group p-8 rounded-[40px] hover:bg-cloud transition-colors">
                  <div className="w-20 h-20 mx-auto mb-8 rounded-2xl bg-trust-blue/5 flex items-center justify-center text-trust-blue">
                    <item.icon size={32} />
                  </div>
                  <h3 className="font-serif text-2xl text-gray-900 mb-4">{item.title}</h3>
                  <p className="font-sans text-sm text-slate leading-relaxed">{item.text}</p>
                </div>
              ))}
            </div>
          </motion.div>
        </section>

        {/* Anonymous Booking Ghost Section */}
        <section className="py-24 px-6 lg:px-12 bg-cloud">
          <motion.div {...fadeInUp} className="max-w-4xl mx-auto bg-pure-white rounded-super p-10 md:p-16 shadow-lg shadow-trust-blue/5 border border-trust-blue/5">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-12 gap-6">
              <div className="space-y-2 text-left">
                <p className="font-sans text-slate text-[10px] uppercase tracking-widest mb-2 font-bold italic">A Fresh Start for Life.</p>
                <h3 className="text-3xl font-serif font-light text-gray-900">Request Confidential Help</h3>
                <p className="font-sans text-sm text-slate">Your inquiry is 100% private. We are here to listen and help.</p>
              </div>
              <div className="flex items-center space-x-2 text-trust-blue bg-trust-blue/5 px-4 py-2 rounded-full border border-trust-blue/10">
                <ShieldCheck size={18} />
                <span className="font-sans text-xs font-bold tracking-widest uppercase text-trust-blue">100% Privacy</span>
              </div>
            </div>

            <form className="space-y-8" onSubmit={handleInquirySubmit}>
              <div className="space-y-4">
                <label className="font-sans text-xs font-bold tracking-[0.2em] text-slate uppercase">Case Brief / Concerns</label>
                <textarea 
                  value={inquiryText}
                  onChange={(e) => setInquiryText(e.target.value)}
                  placeholder="Share a brief about the situation... (Confidentiality Guaranteed)"
                  className="w-full h-32 bg-cloud border border-trust-blue/10 rounded-2xl p-6 font-sans text-slate focus:outline-none focus:border-trust-blue/20 focus:ring-4 focus:ring-trust-blue/5 transition-all resize-none"
                  required
                />
              </div>

              <div className="flex flex-col md:flex-row gap-6">
                <div className="flex-1 space-y-4">
                  <label className="font-sans text-xs font-bold tracking-[0.2em] text-slate uppercase">Contact Number</label>
                  <input 
                    type="text"
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="Enter Mobile Number"
                    className="w-full h-14 bg-cloud border border-trust-blue/10 rounded-2xl px-6 font-sans text-slate focus:outline-none focus:border-trust-blue/20 focus:ring-4 focus:ring-trust-blue/5 transition-all"
                    required
                  />
                </div>
                <div className="md:w-48 flex items-end">
                  <button 
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full h-14 bg-trust-blue text-pure-white rounded-2xl flex items-center justify-center space-x-2 font-sans font-semibold tracking-wide hover:shadow-[0_0_20px_rgba(2,132,199,0.4)] transition-all hover:scale-105 active:scale-95 shadow-lg shadow-trust-blue/10 disabled:opacity-50"
                  >
                    <span>{isSubmitting ? 'Sending...' : 'Request Callback'}</span>
                    {!isSubmitting && <Send size={16} />}
                  </button>
                </div>
              </div>
            </form>
          </motion.div>
        </section>

        {/* Booking Section */}
        <section id="booking" className="py-24 px-6 lg:px-12 bg-cloud">
          <motion.div {...fadeInUp} className="max-w-3xl mx-auto text-center">
            <h2 className="text-4xl font-serif font-light text-gray-900 mb-4">Take the <span className="italic text-trust-blue">first step today.</span></h2>
            <p className="font-sans text-slate mb-12">Schedule a visit to our center. See for yourself why we are trusted.</p>
            
            <div className="bg-pure-white p-8 md:p-12 rounded-[32px] shadow-xl shadow-trust-blue/5 border border-trust-blue/10 min-h-[400px] flex flex-col justify-center">
              <AnimatePresence mode="wait">
                {!bookingSuccess ? (
                  <motion.form 
                    key="booking-form"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onSubmit={handleBookingSubmit}
                    className="grid grid-cols-1 gap-6 text-left"
                  >
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-slate uppercase tracking-widest px-2">Your Name</label>
                      <input name="name" required type="text" className="w-full h-14 bg-cloud border border-trust-blue/5 rounded-2xl px-6 font-sans focus:outline-none focus:border-trust-blue/30 transition-all text-slate" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-slate uppercase tracking-widest px-2">Direct Contact Number</label>
                      <input name="phone" required type="tel" className="w-full h-14 bg-cloud border border-trust-blue/5 rounded-2xl px-6 font-sans focus:outline-none focus:border-trust-blue/30 transition-all text-slate" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-bold text-slate uppercase tracking-widest px-2">Preferred Slot</label>
                      <select name="preferredTime" required className="w-full h-14 bg-cloud border border-trust-blue/5 rounded-2xl px-6 font-sans focus:outline-none focus:border-trust-blue/30 transition-all appearance-none cursor-pointer text-slate">
                        <option>Morning (10:00 - 12:00)</option>
                        <option>Afternoon (14:00 - 16:00)</option>
                      </select>
                    </div>
                    <button 
                      type="submit" 
                      disabled={isSubmitting}
                      className="w-full h-16 bg-trust-blue text-pure-white rounded-2xl font-sans font-bold tracking-wide hover:shadow-[0_0_20px_rgba(2,132,199,0.4)] shadow-lg shadow-trust-blue/10 transition-all mt-4 disabled:opacity-50"
                    >
                      {isSubmitting ? 'Confirming...' : 'Confirm Your Visit'}
                    </button>
                    <div className="mt-8 flex items-center justify-center space-x-2 text-trust-blue">
                      <ShieldCheck size={14} />
                      <span className="text-[10px] font-bold uppercase tracking-widest">Transparency • Trust • Transformation</span>
                    </div>
                  </motion.form>
                ) : (
                  <motion.div 
                    key="booking-success"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="text-center space-y-6 py-12"
                  >
                    <div className="flex justify-center">
                      <motion.div 
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: "spring", damping: 10, stiffness: 100, delay: 0.2 }}
                      >
                        <CheckCircle2 size={100} className="text-calming-sage animate-pulse" strokeWidth={1} />
                      </motion.div>
                    </div>
                    <h3 className="text-3xl font-serif text-gray-900">Visit Scheduled</h3>
                    <p className="font-sans text-slate max-w-sm mx-auto leading-relaxed">
                      Your visit request has been received. Our counselor will contact you shortly to confirm the tour of <span className="font-bold text-trust-blue">ADHYATM NIWAS</span>.
                    </p>
                    
                    <div className="pt-4 flex flex-col space-y-4">
                      <button 
                        onClick={handleAddToCalendar}
                        className="bg-trust-blue text-pure-white px-8 py-4 rounded-2xl font-sans font-bold tracking-wide flex items-center justify-center space-x-3 transition-all hover:scale-[1.02] shadow-lg shadow-trust-blue/10 hover:shadow-[0_0_20px_rgba(2,132,199,0.4)]"
                      >
                        <Calendar size={18} />
                        <span>Add to Calendar</span>
                      </button>
                      
                      <button 
                        onClick={() => setBookingSuccess(false)}
                        className="text-slate font-sans text-[10px] font-bold uppercase tracking-[0.2em] hover:text-trust-blue transition-colors"
                      >
                        Schedule another visit
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </section>

        {/* Support Section */}
        <section className="py-24 px-6 lg:px-12 bg-pure-white text-center">
          <div className="max-w-4xl mx-auto space-y-12">
            <motion.div {...fadeInUp} className="space-y-4">
              <h2 className="text-4xl md:text-5xl font-serif font-light text-gray-900">
                Call us anytime. <span className="italic text-trust-blue">We are here to listen.</span>
              </h2>
              <p className="font-sans text-slate text-lg">Your recovery journey is our priority. Reach out for 100% confidential support.</p>
            </motion.div>

            <motion.div 
              {...fadeInUp}
              transition={{ delay: 0.2 }}
              className="flex flex-col md:flex-row justify-center gap-6"
            >
              <button 
                className="group flex-1 max-w-sm flex items-center justify-center space-x-4 bg-white border border-trust-blue/10 px-8 py-6 rounded-3xl hover:border-trust-blue/20 transition-all hover:scale-105 shadow-sm"
                onClick={() => window.location.href = 'tel:+919422407358'}
              >
                <div className="w-12 h-12 bg-trust-blue/5 rounded-full flex items-center justify-center text-trust-blue group-hover:scale-110 transition-transform">
                  <Phone size={24} />
                </div>
                <div className="text-left">
                  <span className="block text-[10px] font-bold tracking-widest text-slate/50 uppercase">Helpline</span>
                  <span className="block font-sans font-bold text-gray-900">DIRECT ASSIST</span>
                </div>
              </button>

              <button 
                className="group flex-1 max-w-sm flex items-center justify-center space-x-4 bg-white border border-trust-blue/10 px-8 py-6 rounded-3xl hover:border-trust-blue/20 transition-all hover:scale-105 shadow-sm"
                onClick={() => showNotification('Chat initialization... Connecting to Support.')}
              >
                <div className="w-12 h-12 bg-trust-blue/5 rounded-full flex items-center justify-center text-trust-blue group-hover:scale-110 transition-transform">
                  <MessageCircle size={24} />
                </div>
                <div className="text-left">
                  <span className="block text-[10px] font-bold tracking-widest text-slate/50 uppercase">Consultation</span>
                  <span className="block font-sans font-bold text-gray-900">PRIVATE WHATSAPP</span>
                </div>
              </button>
            </motion.div>
          </div>
        </section>
      </main>

      {/* Persistent Mobile Dock */}
      <div className="md:hidden fixed bottom-6 left-1/2 -translate-x-1/2 w-[90%] z-50">
        <nav className="bg-white/70 backdrop-blur-xl border border-white/20 rounded-[32px] p-2 flex items-center justify-around shadow-2xl shadow-trust-blue/10">
          <button onClick={() => window.location.href = '#booking'} className="flex flex-col items-center p-3 text-slate hover:text-trust-blue transition-colors">
            <Calendar size={20} />
            <span className="text-[10px] mt-1 font-bold tracking-tighter uppercase">Visit</span>
          </button>
          <button onClick={() => window.location.href = 'tel:+919422407358'} className="flex flex-col items-center p-3 text-slate hover:text-trust-blue transition-colors">
            <Phone size={20} />
            <span className="text-[10px] mt-1 font-bold tracking-tighter uppercase">Call</span>
          </button>
          <button onClick={() => window.location.href = '#gallery'} className="flex flex-col items-center p-3 text-slate hover:text-trust-blue transition-colors">
            <Sparkles size={20} />
            <span className="text-[10px] mt-1 font-bold tracking-tighter uppercase">Gallery</span>
          </button>
          <button onClick={() => window.location.href = '#booking'} className="flex flex-col items-center p-4 bg-trust-blue text-white rounded-2xl shadow-lg shadow-trust-blue/20">
            <MessageCircle size={20} />
          </button>
        </nav>
      </div>

      {/* Floating Buttons */}
      <AnimatePresence>
        {showBackToTop && (
          <motion.button 
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="fixed bottom-32 right-6 md:right-12 z-50 p-4 bg-trust-blue text-white rounded-full shadow-xl shadow-trust-blue/20 hover:scale-110 active:scale-95 transition-all"
          >
            <ArrowUp size={20} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Custom Toast Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: 50, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 20, x: '-50%' }}
            className={`fixed bottom-24 md:bottom-12 left-1/2 z-[100] px-8 py-4 rounded-2xl shadow-2xl flex items-center space-x-4 border ${
              notification.type === 'success' 
              ? 'bg-emerald-600 border-emerald-500 text-white' 
              : 'bg-red-600 border-red-500 text-white'
            }`}
          >
            {notification.type === 'success' ? <CheckCircle2 size={20} /> : <X size={20} />}
            <span className="font-sans font-bold text-sm tracking-wide">{notification.message}</span>
            <button onClick={() => setNotification(null)} className="ml-4 opacity-50 hover:opacity-100">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="py-16 bg-pure-white border-t border-trust-blue/10 px-6 lg:px-12">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-12 text-left">
            <div className="space-y-4">
              <p className="font-serif text-xl font-bold tracking-tight text-trust-blue uppercase">ADHYATM NIWAS</p>
              <p className="font-sans text-sm text-slate leading-relaxed">
                Near Vishrambag, Sangli-Miraj Road,<br />
                Sangli, Maharashtra 416416.<br />
                Vyasanmukti Kendra & Recovery Home.
              </p>
            </div>
            <div className="space-y-4">
              <p className="font-sans text-xs font-bold uppercase tracking-widest text-slate/50">Status</p>
              <p className="font-sans text-sm text-slate">
                🟢 24/7 Admissions Open<br />
                100% Confidentiality Guaranteed
              </p>
            </div>
            <div className="space-y-4">
              <p className="font-sans text-xs font-bold uppercase tracking-widest text-slate/50">Contact Us</p>
              <p className="font-serif text-2xl text-trust-blue">+91 94224 07358</p>
              <p className="font-sans text-xs text-slate italic">help@adhyatmniwas.com</p>
            </div>
          </div>
          <div className="pt-12 border-t border-trust-blue/5 flex flex-col md:flex-row justify-between items-center gap-8">
            <p className="font-sans text-[10px] text-slate/50 uppercase tracking-widest text-center">© 2026 ADHYATM NIWAS VYASANMUKTI KENDRA. SAFE HAVEN EDITION.</p>
            <div className="flex space-x-8">
               <span className="text-xs font-bold text-slate/50 uppercase tracking-widest pb-1 border-b border-transparent hover:border-trust-blue transition-all cursor-pointer">Privacy Charter</span>
               <span className="text-xs font-bold text-slate/50 uppercase tracking-widest pb-1 border-b border-transparent hover:border-trust-blue transition-all cursor-pointer">Terms of Trust</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

