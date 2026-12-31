import React, { useState, useEffect, useRef } from 'react';
import { auth, db } from './firebaseConfig';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut
} from 'firebase/auth';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  runTransaction
} from 'firebase/firestore';
import './App.css';

function App() {
  // College / Bus UPI, Razorpay Test Key & Scanner Security Configuration
  const UPI_ID = 'abinavbabu9a@oksbi';
  const PAYEE_NAME = 'College Bus Pay System';
  const RAZORPAY_TEST_KEY = 'rzp_test_YOUR_KEY_HERE'; // Replace with your Razorpay Test Key ID
  const SCANNER_ACCESS_KEY = 'BUS-SCAN-2026';
  const DAILY_PASS_DURATION_MS = 20 * 60 * 1000; // 20 minutes

  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Password Visibility States (Eye Icon Toggle)
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [showScannerKey, setShowScannerKey] = useState(false);

  // Bus Scanner Key Lock States
  const [scannerKeyModalOpen, setScannerKeyModalOpen] = useState(false);
  const [scannerKeyInput, setScannerKeyInput] = useState('');
  const [scannerUnlocked, setScannerUnlocked] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);

  // Seat Management State
  const [totalSeats, setTotalSeats] = useState(45);
  const [tempSeatCount, setTempSeatCount] = useState(45);
  const [isRefreshingAdmin, setIsRefreshingAdmin] = useState(false);

  // Profile Setup & Edit States
  const [profileCreated, setProfileCreated] = useState(false);
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('student');
  const [department, setDepartment] = useState('Computer Hardware Engineering');
  const [idNumber, setIdNumber] = useState('');
  const [boardingPoint, setBoardingPoint] = useState('Thrissur');

  // Trip Direction & Type for Self
  const [tripDirection, setTripDirection] = useState('from_college');
  const [tripType, setTripType] = useState('full');
  const [weeklyScheduleType, setWeeklyScheduleType] = useState('mon_fri');

  // Booking Mode Switch ('self' or 'proxy')
  const [bookingMode, setBookingMode] = useState('self');

  // Proxy Booking States
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [beneficiaryId, setBeneficiaryId] = useState('');
  const [beneficiaryRole, setBeneficiaryRole] = useState('student');
  const [beneficiaryBoarding, setBeneficiaryBoarding] = useState('Thrissur');
  const [proxyTripType, setProxyTripType] = useState('full');
  const [proxyTripDirection, setProxyTripDirection] = useState('from_college');
  const [proxyWeeklySchedule, setProxyWeeklySchedule] = useState('mon_fri');

  // Payment Gate Modal States (Fallback when Razorpay checkout isn't opened)
  const [pendingBooking, setPendingBooking] = useState(null);
  const [upiRefId, setUpiRefId] = useState('');
  const [paymentConfirmedCheck, setPaymentConfirmedCheck] = useState(false);
  const [isIssuingPass, setIsIssuingPass] = useState(false);
  const [latestIssuedPass, setLatestIssuedPass] = useState(null);

  // Reschedule Date Modal States
  const [rescheduleTargetPass, setRescheduleTargetPass] = useState(null);
  const [missedDayDate, setMissedDayDate] = useState('');
  const [newTargetDate, setNewTargetDate] = useState('');

  // Expiry Pop-up Alert State
  const [expiryAlertPass, setExpiryAlertPass] = useState(null);
  const [dismissedExpiryAlertIds, setDismissedExpiryAlertIds] = useState([]);

  // QR Scanner / Verifier States
  const [scanPassId, setScanPassId] = useState('');
  const [scannedResult, setScannedResult] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');

  // Search & Filter States (User & Admin)
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userFilterCategory, setUserFilterCategory] = useState('ALL');
  const [adminSearchQuery, setAdminSearchQuery] = useState('');
  const [adminFilterStatus, setAdminFilterStatus] = useState('ALL');

  // Live clock tick for per-pass daily timer
  const [nowTick, setNowTick] = useState(Date.now());

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanIntervalRef = useRef(null);

  const departmentsList = [
    'Computer Hardware Engineering',
    'Artificial Intelligence & Machine Learning Engineering',
    'Electrical & Electronics Engineering',
    'Mechanical Engineering',
    'Civil Engineering'
  ];

  const boardingPointsData = [
    { name: 'Thrissur', staffFull: 1400, staffOne: 800, studentFull: 400, studentOne: 250 },
    { name: 'Power House', staffFull: 1300, staffOne: 700, studentFull: 400, studentOne: 250 },
    { name: 'Thiroor', staffFull: 1100, staffOne: 600, studentFull: 400, studentOne: 250 },
    { name: 'Wadakancheri', staffFull: 800, staffOne: 500, studentFull: 250, studentOne: 150 }
  ];

  const [passCategory, setPassCategory] = useState('daily');
  const [proxyPassCategory, setProxyPassCategory] = useState('daily');

  // List of Issued Passes
  const [passesList, setPassesList] = useState([]);

  const ADMIN_EMAIL = 'admin@college.edu';

  useEffect(() => {
    const interval = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const stopCameraScanner = () => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCameraScanner();
  }, []);

  const handleUnlockScanner = (e) => {
    e.preventDefault();
    if (scannerKeyInput.trim() === SCANNER_ACCESS_KEY) {
      setScannerUnlocked(true);
      setScannerKeyModalOpen(false);
      setScannerKeyInput('');
      setShowScannerKey(false);
      setScannedResult(null);
      setScanPassId('');
      setCameraError('');
    } else {
      alert('Invalid Scanner Key! Only authorized bus scanner operators can enter.');
    }
  };

  const lockScanner = () => {
    stopCameraScanner();
    setScannerUnlocked(false);
    setScannedResult(null);
    setScanPassId('');
    setCameraError('');
  };

  const verifyPassById = async (rawId) => {
    const cleanId = (rawId || '').trim().toUpperCase();
    setScanPassId(cleanId);
    if (!cleanId) return;

    const found = passesList.find((p) => (p.id || '').toUpperCase() === cleanId);
    if (found) {
      setScannedResult(found);
      if (!found.isCancelled && found.docId) {
        try {
          const passRef = doc(db, 'passes', found.docId);
          await updateDoc(passRef, {
            lastVerifiedAt: new Date().toLocaleString()
          });
        } catch (err) {
          console.error('Failed to log scan:', err);
        }
      }
    } else {
      setScannedResult('NOT_FOUND');
    }
  };

  const startCameraScanner = async () => {
    setCameraError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera API not supported on this browser/device. Enter Pass ID manually below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }
      });
      streamRef.current = stream;
      setCameraActive(true);

      setTimeout(async () => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch (_) {}
        }
      }, 100);

      const hasNativeDetector = 'BarcodeDetector' in window;
      let jsQrDecoder = null;
      if (!hasNativeDetector) {
        try {
          const jsQrModule = await import('jsqr');
          jsQrDecoder = jsQrModule.default;
        } catch (_) {
          jsQrDecoder = null;
        }
      }

      scanIntervalRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState !== 4) return;

        try {
          if (hasNativeDetector) {
            const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
              stopCameraScanner();
              verifyPassById(barcodes[0].rawValue);
            }
          } else if (jsQrDecoder && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth || 320;
            canvas.height = video.videoHeight || 240;
            const ctx = canvas.getContext('2d');
            if (ctx && canvas.width > 0 && canvas.height > 0) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQrDecoder(imageData.data, imageData.width, imageData.height);
              if (decoded && decoded.data) {
                stopCameraScanner();
                verifyPassById(decoded.data);
              }
            }
          }
        } catch (_) {
          // Ignore single-frame detection misses
        }
      }, 450);

      if (!hasNativeDetector && !jsQrDecoder) {
        setCameraError(
          'Align QR inside the pointing frame. For auto-decode on older browsers, run `npm install jsqr` or enter Pass ID manually.'
        );
      }
    } catch (err) {
      setCameraError('Camera access blocked or unavailable: ' + err.message + ' (Use manual Pass ID entry below)');
    }
  };

  const getDailyRemainingSeconds = (pass) => {
    const targetEnd = pass.dailyExpiresAt || ((pass.startTimestamp || Date.now()) + DAILY_PASS_DURATION_MS);
    return Math.max(0, Math.floor((targetEnd - nowTick) / 1000));
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getDaysRemaining = (pass) => {
    if (!pass || !pass.expiryTimestamp) return null;
    const diffMs = pass.expiryTimestamp - nowTick;
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  };

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'passes'),
      (snapshot) => {
        const fetchedPasses = snapshot.docs.map((d) => ({
          docId: d.id,
          ...d.data()
        }));
        setPassesList(fetchedPasses);
      },
      (err) => {
        console.error('Passes snapshot error:', err);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || isAdmin || !profileCreated) return;
    const myActiveMonthly = passesList.find((p) => {
      if (p.userId !== user.uid || p.isCancelled || p.category !== 'monthly') return false;
      const daysLeft = getDaysRemaining(p);
      return daysLeft !== null && daysLeft <= 5 && !dismissedExpiryAlertIds.includes(p.id);
    });
    if (myActiveMonthly) {
      setExpiryAlertPass(myActiveMonthly);
    }
  }, [passesList, user, isAdmin, profileCreated, dismissedExpiryAlertIds, nowTick]);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'settings', 'busConfig'),
      (docSnap) => {
        if (docSnap.exists() && typeof docSnap.data().totalSeats === 'number') {
          setTotalSeats(docSnap.data().totalSeats);
          setTempSeatCount(docSnap.data().totalSeats);
        }
      },
      (err) => {
        console.error('Config snapshot error:', err);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const checkUserProfile = async () => {
      if (user && !isAdmin) {
        try {
          const docRef = doc(db, 'users', user.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const data = docSnap.data();
            setFullName(data.fullName || '');
            setRole(data.role || 'student');
            setDepartment(data.department || 'Computer Hardware Engineering');
            setIdNumber(data.idNumber || '');
            setBoardingPoint(data.boardingPoint || 'Thrissur');
            setProfileCreated(true);
          } else {
            setProfileCreated(false);
          }
        } catch (err) {
          console.error('Profile fetch error:', err);
        }
      }
    };
    checkUserProfile();
  }, [user, isAdmin]);

  const activeBookedSeatsCount = passesList.filter((p) => !p.isCancelled).length;
  const refundedPassesCount = passesList.filter((p) => p.isCancelled).length;
  const availableSeatsCount = Math.max(0, totalSeats - activeBookedSeatsCount);

  const handleEmailAuth = async () => {
    if (!email || !password) return alert('Please enter both Email and Password!');
    try {
      if (isSignUp) {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(userCredential.user);
        alert('Account created successfully! Verification email sent to ' + email + '.');
        setIsSignUp(false);
      } else {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        setUser(userCredential.user);
        setScannerUnlocked(false);

        if (userCredential.user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          setIsAdmin(true);
          alert('Welcome Admin! Redirecting to Control Dashboard.');
        } else {
          setIsAdmin(false);
          alert('Login successful! Welcome to College Bus Pass Portal.');
        }
      }
    } catch (error) {
      alert('Authentication Error: ' + error.message);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      alert('Verification email sent again to ' + auth.currentUser.email + '!');
    } catch (error) {
      alert('Error sending verification email: ' + error.message);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) return alert('Please type your Email address first!');
    try {
      await sendPasswordResetEmail(auth, email);
      alert('Password reset link sent to your email address!');
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  const handleLogout = () => {
    stopCameraScanner();
    signOut(auth);
    setUser(null);
    setIsAdmin(false);
    setScannerUnlocked(false);
    setProfileCreated(false);
    setFullName('');
    setIdNumber('');
    setPendingBooking(null);
    setLatestIssuedPass(null);
    setScannedResult(null);
    setExpiryAlertPass(null);
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!fullName || !idNumber) {
      alert('Please complete all required profile fields!');
      return;
    }

    try {
      if (user) {
        await setDoc(doc(db, 'users', user.uid), {
          fullName,
          role,
          department: role === 'student' ? department : 'Staff Lecturer',
          idNumber,
          boardingPoint,
          email: user.email,
          updatedAt: new Date().toISOString()
        });
      }
      setProfileCreated(true);
      alert('Profile saved successfully to database!');
    } catch (error) {
      console.error('Error saving profile: ', error);
      alert('Failed to save profile to database.');
    }
  };

  const calculateSelfFee = () => {
    const selectedStopData = boardingPointsData.find((item) => item.name === boardingPoint);
    if (!selectedStopData) return 0;

    if (passCategory === 'monthly') {
      if (role === 'staff') {
        return tripType === 'full' ? selectedStopData.staffFull : selectedStopData.staffOne;
      } else {
        return tripType === 'full' ? selectedStopData.studentFull : selectedStopData.studentOne;
      }
    } else {
      return role === 'staff' ? 20 : 10;
    }
  };

  const calculateProxyFee = () => {
    const selectedStopData = boardingPointsData.find((item) => item.name === beneficiaryBoarding);
    if (!selectedStopData) return 0;

    if (proxyPassCategory === 'monthly') {
      return beneficiaryRole === 'staff'
        ? (proxyTripType === 'full' ? selectedStopData.staffFull : selectedStopData.staffOne)
        : (proxyTripType === 'full' ? selectedStopData.studentFull : selectedStopData.studentOne);
    } else {
      return beneficiaryRole === 'staff' ? 20 : 10;
    }
  };

  const getSelfRouteLabel = () => {
    if (passCategory === 'monthly' && tripType === 'full') {
      return `${boardingPoint} ⇄ College (Two-Way)`;
    }
    return tripDirection === 'to_college' ? `${boardingPoint} ➔ College` : `College ➔ ${boardingPoint}`;
  };

  const getProxyRouteLabel = () => {
    if (proxyPassCategory === 'monthly' && proxyTripType === 'full') {
      return `${beneficiaryBoarding} ⇄ College (Two-Way)`;
    }
    return proxyTripDirection === 'to_college' ? `${beneficiaryBoarding} ➔ College` : `College ➔ ${beneficiaryBoarding}`;
  };

  const toInputDateString = (dateObj) => {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const downloadPassCalendarInvite = (pass) => {
    const startDate = new Date(pass.startTimestamp || Date.now());
    const endDate = new Date(pass.expiryTimestamp || Date.now() + 30 * 24 * 60 * 60 * 1000);

    const formatIcsDate = (d) => {
      const y = d.getUTCFullYear();
      const m = String(d.getUTCMonth() + 1).padStart(2, '0');
      const day = String(d.getUTCDate()).padStart(2, '0');
      return `${y}${m}${day}`;
    };

    const nextDayAfterExpiry = new Date(endDate.getTime() + 24 * 60 * 60 * 1000);

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//College Bus Pay & Pass System//EN',
      'BEGIN:VEVENT',
      `UID:${pass.id}@collegebuspass`,
      `DTSTAMP:${formatIcsDate(new Date())}T000000Z`,
      `DTSTART;VALUE=DATE:${formatIcsDate(endDate)}`,
      `DTEND;VALUE=DATE:${formatIcsDate(nextDayAfterExpiry)}`,
      `SUMMARY:Bus Pass Expiry (${pass.id} - ${pass.holder})`,
      `DESCRIPTION:Pass ID: ${pass.id} | Type: ${pass.category.toUpperCase()} | Route: ${pass.routeText} | Start: ${startDate.toDateString()} | End: ${endDate.toDateString()}`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${pass.id}-expiry-schedule.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Core Pass Generator called ONLY AFTER payment succeeds
  const commitPassAfterVerifiedPayment = async (bookingPayload, verifiedRefId) => {
    setIsIssuingPass(true);
    const now = new Date();
    const startTs = now.getTime();
    const dailyExpiresAt = startTs + DAILY_PASS_DURATION_MS;
    const d = bookingPayload.draft;

    let expiryText = '';
    let expiryTs = startTs + 24 * 60 * 60 * 1000;

    if (d.category === 'monthly') {
      const expiryDate = new Date();
      expiryDate.setDate(now.getDate() + 30);
      expiryTs = expiryDate.getTime();
      const scheduleLabel = d.weeklySchedule === 'mon_fri' ? 'Weekly 5 Days (Mon-Fri)' : 'All Days';
      expiryText = `${now.toDateString()} ➔ ${expiryDate.toDateString()} (${scheduleLabel}, ${d.trip === 'full' ? 'Full Pass' : 'One Side'})`;
    } else {
      expiryText = `Daily Pass (${now.toDateString()}) • Valid for 20 Mins / Scheduled Day`;
    }

    const generatedPassId = 'PASS-' + Math.floor(100000 + Math.random() * 900000);

    const issuedPassData = {
      ...d,
      id: generatedPassId,
      startTimestamp: startTs,
      dailyExpiresAt,
      expiryTimestamp: expiryTs,
      expiry: expiryText,
      rescheduledDays: 0,
      rescheduledToDate: '',
      rescheduleHistory: [],
      upiId: UPI_ID,
      upiRefId: verifiedRefId,
      status: 'ACTIVE',
      isCancelled: false,
      refundStatus: '',
      lastVerifiedAt: ''
    };

    try {
      await runTransaction(db, async (transaction) => {
        const configRef = doc(db, 'settings', 'busConfig');
        const configSnap = await transaction.get(configRef);
        const currentCapacity =
          configSnap.exists() && typeof configSnap.data().totalSeats === 'number'
            ? configSnap.data().totalSeats
            : totalSeats;

        const currentActiveCount = passesList.filter((p) => !p.isCancelled).length;
        if (currentActiveCount >= currentCapacity) {
          throw new Error('SEAT_FULL');
        }

        const newPassRef = doc(collection(db, 'passes'));
        transaction.set(newPassRef, issuedPassData);
      });

      setLatestIssuedPass(issuedPassData);
      if (bookingPayload.mode === 'proxy') {
        setBeneficiaryName('');
        setBeneficiaryId('');
      }
      setPendingBooking(null);
      setUpiRefId('');
      setPaymentConfirmedCheck(false);
    } catch (e) {
      if (e.message === 'SEAT_FULL') {
        alert('Seat just became full! Another passenger booked the last available seat.');
        setPendingBooking(null);
      } else {
        console.error('Error issuing pass:', e);
        alert('Database error: Failed to issue pass.');
      }
    } finally {
      setIsIssuingPass(false);
    }
  };

  // Opens Razorpay Test Checkout when key & script exist; otherwise opens payment confirmation modal
  const startPaymentFlow = (bookingPayload) => {
    if (availableSeatsCount <= 0) {
      alert('Sorry! All bus seats are currently booked out.');
      return;
    }

    const hasRealTestKey =
      typeof RAZORPAY_TEST_KEY === 'string' &&
      RAZORPAY_TEST_KEY.startsWith('rzp_test_') &&
      !RAZORPAY_TEST_KEY.includes('YOUR_KEY_HERE');

    if (hasRealTestKey && typeof window.Razorpay === 'function') {
      const options = {
        key: RAZORPAY_TEST_KEY,
        amount: Math.round(bookingPayload.amount * 100), // Amount in paise
        currency: 'INR',
        name: PAYEE_NAME,
        description: `${bookingPayload.draft.category.toUpperCase()} Pass - ${bookingPayload.draft.routeText}`,
        prefill: {
          name: bookingPayload.draft.holder,
          email: user?.email || ''
        },
        theme: { color: '#16a34a' },
        handler: function (response) {
          const paymentRef = response?.razorpay_payment_id || `RZP-TEST-${Date.now()}`;
          commitPassAfterVerifiedPayment(bookingPayload, paymentRef);
        },
        modal: {
          ondismiss: function () {
            // Cancelled payment: no pass or QR generated
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
      return;
    }

    setUpiRefId('');
    setPaymentConfirmedCheck(false);
    setPendingBooking(bookingPayload);
  };

  const initiateSelfPayment = () => {
    const finalAmount = calculateSelfFee();
    startPaymentFlow({
      mode: 'self',
      amount: finalAmount,
      draft: {
        userId: user ? user.uid : '',
        holder: fullName,
        holderId: idNumber,
        holderRole: role,
        department: role === 'student' ? department : 'Staff Lecturer',
        phone: '',
        bookedBy: 'Self',
        routeText: getSelfRouteLabel(),
        stop: boardingPoint,
        category: passCategory,
        weeklySchedule: passCategory === 'monthly' ? weeklyScheduleType : 'daily',
        trip: tripType,
        amount: finalAmount
      }
    });
  };

  const initiateProxyPayment = () => {
    if (!beneficiaryName || !beneficiaryId) {
      alert('Please enter Beneficiary Name and Register ID!');
      return;
    }

    const finalAmount = calculateProxyFee();
    startPaymentFlow({
      mode: 'proxy',
      amount: finalAmount,
      draft: {
        userId: user ? user.uid : '',
        holder: beneficiaryName,
        holderId: beneficiaryId,
        holderRole: beneficiaryRole,
        department: beneficiaryRole === 'student' ? 'Computer Hardware Engineering' : 'Staff Lecturer',
        phone: '',
        bookedBy: `${fullName} (${role.toUpperCase()})`,
        routeText: getProxyRouteLabel(),
        stop: beneficiaryBoarding,
        category: proxyPassCategory,
        weeklySchedule: proxyPassCategory === 'monthly' ? proxyWeeklySchedule : 'daily',
        trip: proxyTripType,
        amount: finalAmount
      }
    });
  };

  const handleFallbackModalConfirm = async () => {
    if (!pendingBooking || isIssuingPass) return;
    const cleanUtr = upiRefId.trim();
    if (!paymentConfirmedCheck || cleanUtr.length < 6) {
      alert('Please enter a valid UPI Ref / UTR ID (min 6 chars) and confirm payment transfer!');
      return;
    }
    await commitPassAfterVerifiedPayment(pendingBooking, cleanUtr);
  };

  const handleAdminRefresh = async () => {
    setIsRefreshingAdmin(true);
    try {
      const snap = await getDocs(collection(db, 'passes'));
      const fresh = snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
      setPassesList(fresh);

      const configSnap = await getDoc(doc(db, 'settings', 'busConfig'));
      if (configSnap.exists() && typeof configSnap.data().totalSeats === 'number') {
        setTotalSeats(configSnap.data().totalSeats);
        setTempSeatCount(configSnap.data().totalSeats);
      }
    } catch (err) {
      console.error('Admin refresh error:', err);
      alert('Failed to refresh data.');
    } finally {
      setIsRefreshingAdmin(false);
    }
  };

  const handleAdminDeletePass = async (pass) => {
    if (!pass.docId) return;
    const ok = window.confirm(`Permanently DELETE pass ${pass.id} (${pass.holder}) from database?`);
    if (!ok) return;

    try {
      await deleteDoc(doc(db, 'passes', pass.docId));
      alert(`Pass ${pass.id} deleted permanently.`);
    } catch (err) {
      console.error('Delete pass error:', err);
      alert('Failed to delete pass from database.');
    }
  };

  const openRescheduleModal = (pass) => {
    const todayStr = toInputDateString(new Date());
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    setMissedDayDate(todayStr);
    setNewTargetDate(toInputDateString(tomorrow));
    setRescheduleTargetPass(pass);
  };

  const handleConfirmRescheduleDay = async (e) => {
    e.preventDefault();
    if (!rescheduleTargetPass || !missedDayDate || !newTargetDate) return;

    const targetDateObj = new Date(`${newTargetDate}T18:00:00`);
    const prevCount = rescheduleTargetPass.rescheduledDays || 0;
    const newCount = prevCount + 1;

    const historyEntry = {
      missedDate: missedDayDate,
      shiftedToDate: newTargetDate,
      updatedAt: new Date().toLocaleString()
    };

    try {
      const passRef = doc(db, 'passes', rescheduleTargetPass.docId);

      if (rescheduleTargetPass.category === 'daily') {
        const nextExpiryTs = targetDateObj.getTime() + 24 * 60 * 60 * 1000;
        await updateDoc(passRef, {
          status: 'RESCHEDULED',
          rescheduledToDate: newTargetDate,
          expiryTimestamp: nextExpiryTs,
          expiry: `Rescheduled for ${targetDateObj.toDateString()} (Missed: ${missedDayDate})`,
          rescheduledDays: newCount,
          rescheduleHistory: [...(rescheduleTargetPass.rescheduleHistory || []), historyEntry]
        });
        alert(`Daily pass ${rescheduleTargetPass.id} shifted to ${targetDateObj.toDateString()}!`);
      } else {
        const currentExpiryTs = rescheduleTargetPass.expiryTimestamp || Date.now() + 30 * 24 * 60 * 60 * 1000;
        const updatedExpiryTs = Math.max(currentExpiryTs + 24 * 60 * 60 * 1000, targetDateObj.getTime());
        const updatedExpiryDate = new Date(updatedExpiryTs);
        const startDateStr = new Date(rescheduleTargetPass.startTimestamp || Date.now()).toDateString();
        const scheduleLabel =
          rescheduleTargetPass.weeklySchedule === 'mon_fri' ? 'Weekly 5 Days (Mon-Fri)' : 'All Days';

        await updateDoc(passRef, {
          status: 'ACTIVE',
          rescheduledToDate: newTargetDate,
          expiryTimestamp: updatedExpiryTs,
          expiry: `${startDateStr} ➔ ${updatedExpiryDate.toDateString()} (${scheduleLabel}, +${newCount} Rescheduled)`,
          rescheduledDays: newCount,
          rescheduleHistory: [...(rescheduleTargetPass.rescheduleHistory || []), historyEntry]
        });
        alert(`Missed day (${missedDayDate}) rescheduled! Pass validity extended to ${updatedExpiryDate.toDateString()}.`);
      }

      setRescheduleTargetPass(null);
    } catch (error) {
      console.error('Error rescheduling day:', error);
      alert('Failed to reschedule date in database.');
    }
  };

  const handleRefundOrCancelPass = async (pass) => {
    const confirmMsg = `Claim ₹${pass.amount} refund for pass ${pass.id}? Bus didn't run or trip cancelled.`;
    if (window.confirm(confirmMsg)) {
      try {
        const passRef = doc(db, 'passes', pass.docId);
        await updateDoc(passRef, {
          status: 'REFUNDED',
          isCancelled: true,
          refundStatus: `₹${pass.amount} Refund Initiated to UPI (${pass.upiId || UPI_ID}) in 3-5 days`
        });
        alert(`Refund of ₹${pass.amount} initiated for ${pass.id}!`);
      } catch (error) {
        console.error('Error initiating refund: ', error);
        alert('Failed to update refund status in database.');
      }
    }
  };

  const handleUpdateSeatCapacity = async () => {
    const parsed = Number(tempSeatCount);
    if (Number.isNaN(parsed) || parsed < 1) {
      alert('Enter a valid seat capacity number.');
      return;
    }
    if (parsed < activeBookedSeatsCount) {
      alert(`Cannot reduce total capacity below currently booked active seats (${activeBookedSeatsCount})!`);
      return;
    }

    try {
      const configRef = doc(db, 'settings', 'busConfig');
      await setDoc(configRef, { totalSeats: parsed }, { merge: true });
      setTotalSeats(parsed);
      alert(`Bus seating capacity updated to ${parsed} seats in database.`);
    } catch (error) {
      console.error('Seat update error:', error);
      alert('Failed to update seat capacity in database.');
    }
  };

  const handlePrintPass = (pass) => {
    if (pass.isCancelled) {
      alert('Cancelled / Refunded passes cannot be printed!');
      return;
    }
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(pass.id)}`;
    const printWindow = window.open('', '_blank', 'width=450,height=660');
    printWindow.document.write(`
      <html>
        <head>
          <title>Bus Pass - ${pass.id}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; text-align: center; background: #f8fafc; }
            .ticket { background: white; border: 2px dashed #0f172a; border-radius: 12px; padding: 25px; max-width: 350px; margin: auto; }
            h2 { margin: 0 0 5px 0; color: #0f172a; font-size: 18px; }
            .pass-id { font-size: 20px; font-weight: bold; color: #2563eb; margin: 10px 0; }
            .details { text-align: left; font-size: 14px; line-height: 1.6; border-top: 1px solid #e2e8f0; padding-top: 15px; margin-top: 15px; }
            .status { display: inline-block; padding: 4px 12px; background: #dcfce7; color: #166534; font-weight: bold; border-radius: 20px; font-size: 12px; margin-bottom: 10px; }
          </style>
        </head>
        <body>
          <div class="ticket">
            <h2>🚌 College Bus E-Pass</h2>
            <div class="status">${pass.status || 'ACTIVE'}</div>
            <div class="pass-id">${pass.id}</div>
            <img src="${qrUrl}" alt="QR Code" style="margin: 10px 0;" />
            <div class="details">
              <strong>Passenger:</strong> ${pass.holder}<br/>
              <strong>Register ID:</strong> ${pass.holderId}<br/>
              <strong>Role/Dept:</strong> ${(pass.holderRole || 'student').toUpperCase()} - ${pass.department}<br/>
              <strong>Route:</strong> ${pass.routeText}<br/>
              <strong>Pass Type:</strong> ${pass.category.toUpperCase()}<br/>
              <strong>Rescheduled Days:</strong> ${pass.rescheduledDays || 0}<br/>
              <strong>Amount Paid:</strong> ₹${pass.amount}<br/>
              <strong>UPI / Payment Ref:</strong> ${pass.upiRefId || 'N/A'}<br/>
              <strong>Validity:</strong> ${pass.expiry}
            </div>
          </div>
          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const userPassesList = passesList.filter((p) => {
    if (p.userId !== (user ? user.uid : '')) return false;
    const matchesCat =
      userFilterCategory === 'ALL' ||
      (p.category || '').toUpperCase() === userFilterCategory;
    const q = userSearchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (p.id || '').toLowerCase().includes(q) ||
      (p.holder || '').toLowerCase().includes(q) ||
      (p.routeText || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const filteredAdminPasses = passesList.filter((p) => {
    const passStatus = p.status || (p.isCancelled ? 'REFUNDED' : 'ACTIVE');
    const passRole = (p.holderRole || 'student').toUpperCase();
    const matchesFilter =
      adminFilterStatus === 'ALL' ||
      (p.category || '').toUpperCase() === adminFilterStatus ||
      passStatus.toUpperCase() === adminFilterStatus ||
      passRole === adminFilterStatus;
    const q = adminSearchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (p.id || '').toLowerCase().includes(q) ||
      (p.holder || '').toLowerCase().includes(q) ||
      (p.holderId || '').toLowerCase().includes(q) ||
      (p.holderRole || '').toLowerCase().includes(q) ||
      (p.routeText || '').toLowerCase().includes(q);
    return matchesFilter && matchesSearch;
  });

  const upiPaymentUri = pendingBooking
    ? `upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent(PAYEE_NAME)}&am=${encodeURIComponent(pendingBooking.amount)}&cu=INR&tn=${encodeURIComponent(`BusTicket-${pendingBooking.draft.holderId}`)}`
    : '';

  const renderScannerDutyView = () => (
    <div style={{ maxWidth: '560px', margin: '35px auto', padding: '0 20px' }}>
      <div style={{ backgroundColor: 'white', padding: '26px', borderRadius: '14px', border: '1px solid #e2e8f0', boxShadow: '0 6px 20px rgba(0,0,0,0.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px' }}>📷 Bus Scanner Duty Console</h3>
            <small style={{ color: '#64748b' }}>Authorized Scanner Access • Scan & Verify Tickets Only</small>
          </div>
          {!cameraActive ? (
            <button
              onClick={startCameraScanner}
              style={{ padding: '8px 14px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '700', fontSize: '12px', cursor: 'pointer' }}
            >
              📷 Start Camera
            </button>
          ) : (
            <button
              onClick={stopCameraScanner}
              style={{ padding: '8px 14px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '700', fontSize: '12px', cursor: 'pointer' }}
            >
              ⏹ Stop Camera
            </button>
          )}
        </div>

        {cameraError && (
          <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fcd34d', color: '#92400e', padding: '10px', borderRadius: '8px', fontSize: '12px', marginBottom: '12px' }}>
            {cameraError}
          </div>
        )}

        {cameraActive && (
          <div style={{ marginBottom: '14px', textAlign: 'center', backgroundColor: '#0f172a', padding: '12px', borderRadius: '12px', position: 'relative' }}>
            <div style={{ position: 'relative', display: 'inline-block', width: '100%', maxHeight: '260px', overflow: 'hidden', borderRadius: '8px' }}>
              <video ref={videoRef} style={{ width: '100%', maxHeight: '260px', objectFit: 'cover', display: 'block' }} playsInline muted />
              <canvas ref={canvasRef} style={{ display: 'none' }} />

              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: '170px',
                  height: '170px',
                  border: '2px solid #38bdf8',
                  borderRadius: '14px',
                  boxShadow: '0 0 0 999px rgba(15, 23, 42, 0.42)',
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <span style={{ color: '#38bdf8', fontSize: '11px', fontWeight: '800', backgroundColor: 'rgba(15,23,42,0.75)', padding: '3px 7px', borderRadius: '4px' }}>
                  🎯 QR POINT
                </span>
              </div>
            </div>
            <div style={{ color: '#e2e8f0', fontSize: '11px', fontWeight: '600', marginTop: '8px' }}>
              Align passenger QR inside the pointing box or enter Pass ID below
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: '10px', marginBottom: '14px' }}>
          <input
            type="text"
            placeholder="Scan or enter Pass ID (e.g. PASS-123456)"
            value={scanPassId}
            onChange={(e) => setScanPassId(e.target.value)}
            style={{ flex: 1, padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
          />
          <button
            onClick={() => verifyPassById(scanPassId)}
            style={{ padding: '10px 18px', backgroundColor: '#16a34a', color: 'white', border: 'none', borderRadius: '6px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
          >
            Verify Pass
          </button>
        </div>

        {scannedResult === 'NOT_FOUND' && (
          <div style={{ backgroundColor: '#fef2f2', padding: '12px', borderRadius: '8px', color: '#991b1b', fontWeight: 'bold', fontSize: '13px' }}>
            ❌ INVALID / UNREGISTERED PASS ID
          </div>
        )}

        {scannedResult && scannedResult !== 'NOT_FOUND' && (
          <div style={{
            backgroundColor: scannedResult.isCancelled ? '#fef2f2' : '#f0fdf4',
            padding: '14px',
            borderRadius: '8px',
            border: `1px solid ${scannedResult.isCancelled ? '#fca5a5' : '#86efac'}`
          }}>
            <div style={{ fontWeight: '800', fontSize: '14px', color: scannedResult.isCancelled ? '#dc2626' : '#16a34a' }}>
              {scannedResult.isCancelled ? '❌ PASS CANCELLED / REFUNDED — DO NOT ALLOW' : `✅ ${scannedResult.status || 'ACTIVE'} VERIFIED TICKET`}
            </div>
            <p style={{ margin: '6px 0 0 0', fontSize: '13px', color: '#1e293b', lineHeight: '1.5' }}>
              <b>Pass ID:</b> {scannedResult.id}<br />
              <b>Passenger:</b> {scannedResult.holder} ({scannedResult.holderId}) • <b>{(scannedResult.holderRole || 'student').toUpperCase()}</b><br />
              <b>Route:</b> {scannedResult.routeText}<br />
              <b>Validity:</b> {scannedResult.expiry}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div style={{ fontFamily: "'Inter', sans-serif", backgroundColor: '#f1f5f9', minHeight: '100vh', margin: 0, paddingBottom: '50px' }}>

      {/* PROFESSIONAL NAVBAR */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#0f172a', color: 'white', padding: '16px 40px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '24px' }}>🚌</span>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700', letterSpacing: '0.5px' }}>College Bus Pay & Pass System</h2>
        </div>

        {scannerUnlocked && !user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '12px', backgroundColor: '#16a34a', padding: '6px 12px', borderRadius: '20px', fontWeight: '700' }}>
              🔒 SCANNER ONLY MODE
            </span>
            <button
              onClick={lockScanner}
              style={{ padding: '8px 14px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', fontSize: '12px' }}
            >
              Lock & Exit Scanner
            </button>
          </div>
        )}

        {user && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '13px', background: isAdmin ? '#b91c1c' : '#334155', padding: '6px 14px', borderRadius: '20px', fontWeight: '600' }}>
              {isAdmin ? '🛡️ ADMIN ACCOUNT' : `👤 ${fullName || user.email}`}
            </span>
            {!isAdmin && !user.emailVerified && (
              <button
                onClick={handleResendVerification}
                style={{ padding: '7px 12px', backgroundColor: '#f59e0b', color: '#0f172a', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '700', fontSize: '11px' }}
              >
                ✉️ Verify Email
              </button>
            )}
            {!isAdmin && profileCreated && (
              <button
                onClick={() => setProfileCreated(false)}
                style={{ padding: '8px 14px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', fontSize: '12px' }}
              >
                ✏️ Edit Profile
              </button>
            )}
            <button onClick={handleLogout} style={{ padding: '8px 16px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', fontSize: '13px' }}>Logout</button>
          </div>
        )}
      </header>

      {/* POST-PAYMENT ISSUED PASS MODAL */}
      {latestIssuedPass && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.7)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1250, padding: '20px' }}>
          <div style={{ backgroundColor: 'white', padding: '28px', borderRadius: '16px', maxWidth: '390px', width: '100%', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.3)', border: '2px solid #16a34a' }}>
            <div style={{ fontSize: '34px', marginBottom: '6px' }}>🎉</div>
            <h3 style={{ margin: '0 0 4px 0', color: '#166534', fontSize: '19px' }}>Payment Verified — Pass Issued!</h3>
            <p style={{ margin: '0 0 12px 0', color: '#2563eb', fontWeight: '800', fontSize: '17px' }}>{latestIssuedPass.id}</p>
            <div style={{ display: 'inline-block', padding: '10px', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #cbd5e1', marginBottom: '12px' }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(latestIssuedPass.id)}`}
                alt="Issued Pass QR Code"
                style={{ display: 'block', width: '150px', height: '150px' }}
              />
            </div>
            <div style={{ fontSize: '12px', color: '#334155', marginBottom: '16px', lineHeight: '1.5' }}>
              <b>Passenger:</b> {latestIssuedPass.holder} ({latestIssuedPass.holderId}) • <b>{(latestIssuedPass.holderRole || 'student').toUpperCase()}</b><br />
              <b>Route:</b> {latestIssuedPass.routeText}<br />
              <b>Amount Paid:</b> ₹{latestIssuedPass.amount} (Ref: {latestIssuedPass.upiRefId})
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => handlePrintPass(latestIssuedPass)}
                style={{ flex: 1, padding: '10px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', fontSize: '12px' }}
              >
                🖨️ Print
              </button>
              <button
                onClick={() => setLatestIssuedPass(null)}
                style={{ flex: 1, padding: '10px', backgroundColor: '#16a34a', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer', fontSize: '12px' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPIRY POP-UP ALERT */}
      {expiryAlertPass && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1200, padding: '20px' }}>
          <div style={{ backgroundColor: 'white', padding: '26px', borderRadius: '14px', maxWidth: '400px', width: '100%', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.3)', border: '2px solid #f59e0b' }}>
            <div style={{ fontSize: '36px', marginBottom: '8px' }}>⏰</div>
            <h3 style={{ margin: '0 0 8px 0', color: '#92400e', fontSize: '19px' }}>Pass Expiry Alert!</h3>
            <p style={{ margin: '0 0 14px 0', color: '#334155', fontSize: '13px', lineHeight: '1.5' }}>
              Your monthly pass <b>{expiryAlertPass.id}</b> will expire in{' '}
              <b>{Math.max(0, getDaysRemaining(expiryAlertPass))} day(s)</b>.<br />
              <b>Validity:</b> {expiryAlertPass.expiry}
            </p>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                onClick={() => downloadPassCalendarInvite(expiryAlertPass)}
                style={{ padding: '10px 14px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '12px', cursor: 'pointer' }}
              >
                📅 Schedule in Calendar
              </button>
              <button
                onClick={() => {
                  setDismissedExpiryAlertIds((prev) => [...prev, expiryAlertPass.id]);
                  setExpiryAlertPass(null);
                }}
                style={{ padding: '10px 16px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '12px', cursor: 'pointer' }}
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESCHEDULE DATE MODAL */}
      {rescheduleTargetPass && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1150, padding: '20px' }}>
          <div style={{ backgroundColor: 'white', padding: '26px', borderRadius: '14px', maxWidth: '390px', width: '100%', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
            <h3 style={{ margin: '0 0 6px 0', color: '#0f172a', fontSize: '18px' }}>🔄 Reschedule Bus Date</h3>
            <p style={{ margin: '0 0 16px 0', color: '#64748b', fontSize: '12px' }}>
              Pass: <b>{rescheduleTargetPass.id}</b> ({rescheduleTargetPass.category.toUpperCase()}) • Bus missed? Shift to another date.
            </p>
            <form onSubmit={handleConfirmRescheduleDay}>
              <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155' }}>Missed / Non-Operating Date:</label>
              <input
                type="date"
                value={missedDayDate}
                onChange={(e) => setMissedDayDate(e.target.value)}
                style={{ width: '100%', padding: '10px', marginTop: '5px', marginBottom: '14px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                required
              />

              <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155' }}>New Scheduled Date:</label>
              <input
                type="date"
                value={newTargetDate}
                onChange={(e) => setNewTargetDate(e.target.value)}
                style={{ width: '100%', padding: '10px', marginTop: '5px', marginBottom: '18px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                required
              />

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setRescheduleTargetPass(null)}
                  style={{ flex: 1, padding: '10px', backgroundColor: '#e2e8f0', color: '#1e293b', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ flex: 2, padding: '10px', backgroundColor: '#16a34a', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}
                >
                  ✅ Save New Date
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCANNER KEY MODAL WITH EYE TOGGLE */}
      {scannerKeyModalOpen && !scannerUnlocked && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.7)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1100, padding: '20px' }}>
          <div style={{ backgroundColor: 'white', padding: '28px', borderRadius: '14px', maxWidth: '360px', width: '100%', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ fontSize: '34px', marginBottom: '8px' }}>🔑</div>
            <h3 style={{ margin: '0 0 6px 0', color: '#0f172a', fontSize: '18px' }}>Scanner Key Required</h3>
            <p style={{ margin: '0 0 16px 0', color: '#64748b', fontSize: '12px' }}>
              Enter the special bus scanner passcode to access ticket scanning only.
            </p>
            <form onSubmit={handleUnlockScanner}>
              <div style={{ position: 'relative', marginBottom: '14px' }}>
                <input
                  type={showScannerKey ? 'text' : 'password'}
                  placeholder="Enter Scanner Passcode / Key"
                  value={scannerKeyInput}
                  onChange={(e) => setScannerKeyInput(e.target.value)}
                  style={{ width: '100%', padding: '11px 42px 11px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontSize: '14px' }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowScannerKey((prev) => !prev)}
                  title={showScannerKey ? 'Hide key' : 'Show key'}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '16px'
                  }}
                >
                  {showScannerKey ? '🙈' : '👁️'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => { setScannerKeyModalOpen(false); setScannerKeyInput(''); setShowScannerKey(false); }}
                  style={{ flex: 1, padding: '10px', backgroundColor: '#e2e8f0', color: '#1e293b', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ flex: 1, padding: '10px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Unlock Scanner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PAYMENT TRANSFER MODAL (USED WHEN RAZORPAY KEY IS NOT YET CONFIGURED) */}
      {pendingBooking && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000, padding: '20px' }}>
          <div style={{ backgroundColor: 'white', padding: '28px', borderRadius: '16px', maxWidth: '410px', width: '100%', textAlign: 'center', boxShadow: '0 20px 40px rgba(0,0,0,0.25)', border: '1px solid #e2e8f0' }}>
            <h3 style={{ margin: '0 0 6px 0', color: '#0f172a', fontSize: '20px' }}>💳 Transfer Money First</h3>
            <p style={{ margin: '0 0 12px 0', color: '#64748b', fontSize: '12px', lineHeight: '1.45' }}>
              Passenger: <b>{pendingBooking.draft.holder}</b> ({pendingBooking.draft.holderId}) • <b>{(pendingBooking.draft.holderRole || 'student').toUpperCase()}</b><br />
              <span style={{ color: '#b91c1c', fontWeight: '700' }}>Add your Razorpay Test Key in RAZORPAY_TEST_KEY or transfer ₹{pendingBooking.amount} & enter UTR/Ref ID.</span>
            </p>

            <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #86efac', borderRadius: '10px', padding: '12px', marginBottom: '14px' }}>
              <div style={{ fontSize: '24px', fontWeight: '800', color: '#166534' }}>₹{pendingBooking.amount}</div>
              <div style={{ fontSize: '12px', color: '#15803d', marginTop: '4px' }}>
                Transfer to UPI ID: <b>{UPI_ID}</b>
              </div>
            </div>

            <div style={{ display: 'inline-block', padding: '10px', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #cbd5e1', marginBottom: '12px' }}>
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(upiPaymentUri)}`}
                alt="UPI Payment QR Code"
                style={{ display: 'block', width: '160px', height: '160px' }}
              />
              <div style={{ fontSize: '11px', color: '#475569', fontWeight: '600', marginTop: '6px' }}>Step 1: Scan QR or open UPI app to send ₹{pendingBooking.amount}</div>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <a
                href={upiPaymentUri}
                style={{
                  display: 'inline-block',
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px',
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  border: '1px solid #bfdbfe',
                  borderRadius: '8px',
                  textDecoration: 'none',
                  fontWeight: '700',
                  fontSize: '13px'
                }}
              >
                📱 Open UPI App to Pay ₹{pendingBooking.amount}
              </a>
            </div>

            <div style={{ textAlign: 'left', marginBottom: '12px' }}>
              <label style={{ fontSize: '12px', fontWeight: '700', color: '#334155' }}>Step 2: Enter UPI Ref / UTR Number (Required):*</label>
              <input
                type="text"
                placeholder="e.g. 412345678901"
                value={upiRefId}
                onChange={(e) => setUpiRefId(e.target.value)}
                style={{ width: '100%', padding: '10px', marginTop: '6px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontSize: '13px' }}
              />
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', textAlign: 'left', fontSize: '12px', color: '#1e293b', marginBottom: '16px', cursor: 'pointer', fontWeight: '600' }}>
              <input
                type="checkbox"
                checked={paymentConfirmedCheck}
                onChange={(e) => setPaymentConfirmedCheck(e.target.checked)}
              />
              <span>Step 3: I have transferred ₹{pendingBooking.amount} from my account</span>
            </label>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => { setPendingBooking(null); setPaymentConfirmedCheck(false); }}
                disabled={isIssuingPass}
                style={{ flex: 1, padding: '12px', backgroundColor: '#e2e8f0', color: '#1e293b', border: 'none', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleFallbackModalConfirm}
                disabled={isIssuingPass || !paymentConfirmedCheck || upiRefId.trim().length < 6}
                style={{
                  flex: 2,
                  padding: '12px',
                  backgroundColor: (!paymentConfirmedCheck || upiRefId.trim().length < 6) ? '#94a3b8' : '#16a34a',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '700',
                  cursor: (!paymentConfirmedCheck || upiRefId.trim().length < 6) ? 'not-allowed' : 'pointer'
                }}
              >
                {isIssuingPass ? 'Issuing Ticket...' : '✅ Generate Ticket After Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SCANNER DUTY VIEW OR LOGIN / DASHBOARD */}
      {!user && scannerUnlocked ? (
        renderScannerDutyView()
      ) : !user ? (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh', padding: '20px' }}>
          <div style={{ backgroundColor: 'white', padding: '36px', borderRadius: '16px', boxShadow: '0 15px 35px rgba(0,0,0,0.06)', width: '380px', textAlign: 'center', border: '1px solid #e2e8f0' }}>
            <div style={{ fontSize: '42px', marginBottom: '10px' }}>🚌</div>
            <h2 style={{ color: '#0f172a', marginBottom: '8px', fontSize: '22px', fontWeight: '700' }}>{isSignUp ? 'Create Account' : 'Portal Sign In'}</h2>
            <p style={{ color: '#64748b', fontSize: '13px', marginBottom: '22px' }}>
              {isSignUp ? 'Sign up to receive an email verification link' : 'Enter your credentials to access the bus pass system'}
            </p>

            <input
              type="email" placeholder="Email Address" value={email}
              onChange={(e) => setEmail(e.target.value)}
              style={{ padding: '12px 15px', width: '100%', marginBottom: '14px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', outline: 'none', fontSize: '14px' }}
            />

            <div style={{ position: 'relative', marginBottom: '14px' }}>
              <input
                type={showAuthPassword ? 'text' : 'password'}
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ padding: '12px 44px 12px 15px', width: '100%', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', outline: 'none', fontSize: '14px' }}
              />
              <button
                type="button"
                onClick={() => setShowAuthPassword((prev) => !prev)}
                title={showAuthPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '16px'
                }}
              >
                {showAuthPassword ? '🙈' : '👁️'}
              </button>
            </div>

            <button onClick={handleEmailAuth} style={{ padding: '12px', width: '100%', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '700', fontSize: '15px', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)' }}>
              {isSignUp ? 'Sign Up & Send Verification' : 'Sign In'}
            </button>

            <button
              onClick={() => setScannerKeyModalOpen(true)}
              style={{ marginTop: '12px', padding: '11px', width: '100%', backgroundColor: '#0f172a', color: '#38bdf8', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: '700', fontSize: '13px' }}
            >
              🔑 Bus Scanner Duty (Key Required)
            </button>

            <p style={{ fontSize: '11px', color: '#94a3b8', marginTop: '12px' }}>Note: Admin email: <code>admin@college.edu</code></p>

            <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
              {!isSignUp && (
                <span onClick={handleForgotPassword} style={{ color: '#ef4444', cursor: 'pointer', textDecoration: 'underline' }}>Forgot Password?</span>
              )}
              <span onClick={() => setIsSignUp(!isSignUp)} style={{ color: '#2563eb', cursor: 'pointer', textDecoration: 'underline', marginLeft: 'auto' }}>
                {isSignUp ? 'Existing user? Sign In' : 'Create Account'}
              </span>
            </div>
          </div>
        </div>

      ) : isAdmin ? (

        /* ==================== ADMIN DASHBOARD ==================== */
        <div style={{ maxWidth: '1140px', margin: '30px auto', padding: '0 20px' }}>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px', flexWrap: 'wrap', gap: '10px' }}>
            <h2 style={{ color: '#0f172a', margin: 0, fontSize: '24px', fontWeight: '800' }}>🛡️ Bus Coordinator & Admin Control Dashboard</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                onClick={handleAdminRefresh}
                disabled={isRefreshingAdmin}
                style={{ padding: '8px 14px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '12px', cursor: 'pointer' }}
              >
                {isRefreshingAdmin ? '🔄 Refreshing...' : '🔄 Refresh Data'}
              </button>
              <span style={{ backgroundColor: '#1e293b', color: '#38bdf8', padding: '8px 16px', borderRadius: '8px', fontWeight: '700', fontSize: '13px' }}>
                Admin Management Console
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '14px', marginBottom: '30px' }}>
            <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Total Capacity</span>
              <h2 style={{ margin: '8px 0 0 0', color: '#0f172a', fontSize: '26px' }}>{totalSeats}</h2>
            </div>
            <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#166534', textTransform: 'uppercase' }}>Available Seats</span>
              <h2 style={{ margin: '8px 0 0 0', color: '#16a34a', fontSize: '26px' }}>{availableSeatsCount}</h2>
            </div>
            <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#1e40af', textTransform: 'uppercase' }}>Active Bookings</span>
              <h2 style={{ margin: '8px 0 0 0', color: '#2563eb', fontSize: '26px' }}>{activeBookedSeatsCount}</h2>
            </div>
            <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#991b1b', textTransform: 'uppercase' }}>Refunded Passes</span>
              <h2 style={{ margin: '8px 0 0 0', color: '#dc2626', fontSize: '26px' }}>{refundedPassesCount}</h2>
            </div>
            <div style={{ backgroundColor: 'white', padding: '18px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#854d0e', textTransform: 'uppercase' }}>Net Revenue</span>
              <h2 style={{ margin: '8px 0 0 0', color: '#ca8a04', fontSize: '26px' }}>
                ₹{passesList.filter((p) => !p.isCancelled).reduce((sum, p) => sum + p.amount, 0)}
              </h2>
            </div>
          </div>

          <div style={{ backgroundColor: 'white', padding: '25px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '30px' }}>
            <h3 style={{ margin: '0 0 15px 0', color: '#0f172a', fontSize: '18px' }}>🪑 Seat Capacity Settings</h3>
            <p style={{ color: '#64748b', fontSize: '13px', marginBottom: '15px' }}>
              Adjust total physical bus seat capacity (Currently active bookings: <b>{activeBookedSeatsCount}</b>):
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                type="number" value={tempSeatCount}
                onChange={(e) => setTempSeatCount(e.target.value)}
                style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', width: '100px', fontWeight: 'bold' }}
              />
              <button onClick={handleUpdateSeatCapacity} style={{ padding: '10px 20px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer' }}>
                Update Capacity
              </button>
            </div>
          </div>

          <div style={{ backgroundColor: 'white', padding: '25px', borderRadius: '12px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
              <h3 style={{ margin: 0, color: '#0f172a', fontSize: '18px' }}>📋 Passengers, Roles & Refunds List ({filteredAdminPasses.length})</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="Search Pass ID, Name, Role, Route..."
                  value={adminSearchQuery}
                  onChange={(e) => setAdminSearchQuery(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
                {['ALL', 'STUDENT', 'STAFF', 'DAILY', 'MONTHLY', 'RESCHEDULED', 'REFUNDED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setAdminFilterStatus(st)}
                    style={{
                      padding: '7px 11px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: adminFilterStatus === st ? '#0f172a' : 'white',
                      color: adminFilterStatus === st ? 'white' : '#334155',
                      fontSize: '11px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {filteredAdminPasses.length === 0 ? (
              <p style={{ color: '#94a3b8', fontStyle: 'italic', textAlign: 'center', padding: '20px' }}>No matching bus passes found.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'left', minWidth: '780px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569' }}>
                    <th style={{ padding: '12px' }}>Pass ID</th>
                    <th style={{ padding: '12px' }}>Passenger</th>
                    <th style={{ padding: '12px' }}>Role</th>
                    <th style={{ padding: '12px' }}>Type & Route</th>
                    <th style={{ padding: '12px' }}>Payment Ref</th>
                    <th style={{ padding: '12px' }}>Amount</th>
                    <th style={{ padding: '12px' }}>Status</th>
                    <th style={{ padding: '12px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAdminPasses.map((pass) => {
                    const pRole = (pass.holderRole || 'student').toUpperCase();
                    return (
                      <tr key={pass.docId || pass.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                        <td style={{ padding: '12px', fontWeight: 'bold', color: '#2563eb' }}>{pass.id}</td>
                        <td style={{ padding: '12px', fontWeight: '600' }}>{pass.holder} <span style={{ color: '#64748b', fontSize: '11px' }}>({pass.holderId})</span></td>
                        <td style={{ padding: '12px' }}>
                          <span style={{
                            backgroundColor: pRole === 'STAFF' ? '#fef3c7' : '#e0e7ff',
                            color: pRole === 'STAFF' ? '#92400e' : '#3730a3',
                            padding: '3px 8px',
                            borderRadius: '4px',
                            fontWeight: '800',
                            fontSize: '11px'
                          }}>
                            {pRole === 'STAFF' ? '👨‍🏫 STAFF' : '🎓 STUDENT'}
                          </span>
                        </td>
                        <td style={{ padding: '12px' }}><b>{(pass.category || '').toUpperCase()}</b> • {pass.routeText}</td>
                        <td style={{ padding: '12px', fontSize: '11px', color: '#475569' }}>{pass.upiRefId || 'N/A'}</td>
                        <td style={{ padding: '12px', fontWeight: 'bold' }}>₹{pass.amount}</td>
                        <td style={{ padding: '12px' }}>
                          <span style={{ backgroundColor: pass.isCancelled ? '#fee2e2' : pass.status === 'RESCHEDULED' ? '#dbeafe' : '#dcfce7', color: pass.isCancelled ? '#991b1b' : pass.status === 'RESCHEDULED' ? '#1e40af' : '#166534', padding: '4px 8px', borderRadius: '4px', fontWeight: 'bold', fontSize: '11px' }}>
                            {pass.status || (pass.isCancelled ? 'REFUNDED' : 'ACTIVE')}
                          </span>
                        </td>
                        <td style={{ padding: '12px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {!pass.isCancelled && (
                            <button onClick={() => handleRefundOrCancelPass(pass)} style={{ padding: '6px 9px', backgroundColor: '#f59e0b', color: '#0f172a', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}>
                              Refund
                            </button>
                          )}
                          <button onClick={() => handleAdminDeletePass(pass)} style={{ padding: '6px 9px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}>
                            🗑️ Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

        </div>

      ) : !profileCreated ? (

        /* PROFILE SETUP & EDIT SECTION */
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '40px', padding: '0 20px' }}>
          <div style={{ backgroundColor: 'white', padding: '30px 40px', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.08)', width: '420px', maxWidth: '100%', border: '1px solid #e2e8f0' }}>
            <h3 style={{ textAlign: 'center', color: '#0f172a', marginBottom: '20px' }}>{fullName || idNumber ? 'Edit Profile' : 'Setup Profile'}</h3>
            <form onSubmit={handleProfileSubmit}>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Role:</label><br />
              <select value={role} onChange={(e) => setRole(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '15px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                <option value="student">Student</option>
                <option value="staff">Staff / Lecturer</option>
              </select>

              <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Full Name:</label><br />
              <input type="text" placeholder="Enter full name" value={fullName} onChange={(e) => setFullName(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '15px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} required /><br />

              {role === 'student' && (
                <>
                  <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Department:</label><br />
                  <select value={department} onChange={(e) => setDepartment(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '15px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    {departmentsList.map((dept, idx) => <option key={idx} value={dept}>{dept}</option>)}
                  </select>
                </>
              )}

              <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Register ID Number:</label><br />
              <input type="text" placeholder="e.g. CE202601" value={idNumber} onChange={(e) => setIdNumber(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '15px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} required /><br />

              <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Boarding Point:</label><br />
              <select value={boardingPoint} onChange={(e) => setBoardingPoint(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '25px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                {boardingPointsData.map((pt, idx) => <option key={idx} value={pt.name}>{pt.name}</option>)}
              </select>

              <div style={{ display: 'flex', gap: '10px' }}>
                {(fullName || idNumber) && (
                  <button
                    type="button"
                    onClick={() => setProfileCreated(true)}
                    style={{ flex: 1, padding: '12px', backgroundColor: '#e2e8f0', color: '#1e293b', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '14px' }}
                  >
                    Cancel
                  </button>
                )}
                <button type="submit" style={{ flex: 2, padding: '12px', backgroundColor: '#16a34a', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '15px' }}>
                  Save Profile & Continue
                </button>
              </div>
            </form>
          </div>
        </div>

      ) : (

        /* USER PASS BOOKING DASHBOARD */
        <div style={{ maxWidth: '850px', margin: '30px auto', padding: '0 20px' }}>

          {/* LIVE SEAT AVAILABILITY BANNER */}
          <div style={{ backgroundColor: '#0f172a', color: 'white', padding: '18px 25px', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '16px' }}>Bus Seating Capacity Status</h4>
              <small style={{ color: '#94a3b8' }}>Total Seats: {totalSeats} | Active Booked: {activeBookedSeatsCount} • Role: {role.toUpperCase()}</small>
            </div>
            <div style={{ backgroundColor: availableSeatsCount > 0 ? '#16a34a' : '#dc2626', padding: '8px 18px', borderRadius: '20px', fontWeight: 'bold', fontSize: '14px' }}>
              {availableSeatsCount > 0 ? `🟢 ${availableSeatsCount} Seats Available` : '🔴 House Full'}
            </div>
          </div>

          {/* Mode Tabs */}
          <div style={{ display: 'flex', gap: '15px', marginBottom: '25px' }}>
            <button onClick={() => setBookingMode('self')} style={{ flex: 1, padding: '12px', backgroundColor: bookingMode === 'self' ? '#2563eb' : 'white', color: bookingMode === 'self' ? 'white' : '#334155', border: '1px solid #cbd5e1', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '15px' }}>
              🎫 Book Pass for Self
            </button>
            <button onClick={() => setBookingMode('proxy')} style={{ flex: 1, padding: '12px', backgroundColor: bookingMode === 'proxy' ? '#2563eb' : 'white', color: bookingMode === 'proxy' ? 'white' : '#334155', border: '1px solid #cbd5e1', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer', fontSize: '15px' }}>
              👥 Proxy Booking (For Others)
            </button>
          </div>

          {/* SELF BOOKING */}
          {bookingMode === 'self' && (
            <div style={{ backgroundColor: 'white', padding: '30px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '30px' }}>
              <h3 style={{ color: '#0f172a', marginTop: 0 }}>Self Pass Booking ({role.toUpperCase()})</h3>

              <div style={{ margin: '20px 0', padding: '15px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <label style={{ marginTop: '4px', display: 'inline-block', cursor: 'pointer', fontWeight: '500' }}>
                  <input type="radio" name="selfPassCategory" checked={passCategory === 'daily'} onChange={() => setPassCategory('daily')} />
                  <b> Daily Pass (Staff: ₹20 / Student: ₹10)</b>
                </label><br />
                <label style={{ marginTop: '10px', display: 'inline-block', cursor: 'pointer', fontWeight: '500' }}>
                  <input type="radio" name="selfPassCategory" checked={passCategory === 'monthly'} onChange={() => setPassCategory('monthly')} />
                  <b> Monthly Pass</b>
                </label>
              </div>

              {passCategory === 'monthly' && (
                <>
                  <div style={{ margin: '15px 0', padding: '15px', backgroundColor: '#eff6ff', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                    <div style={{ fontSize: '12px', fontWeight: '700', color: '#1e40af', marginBottom: '8px' }}>Weekly Schedule Pattern:</div>
                    <label style={{ marginRight: '20px', cursor: 'pointer', fontSize: '13px' }}>
                      <input type="radio" name="selfWeeklySchedule" checked={weeklyScheduleType === 'mon_fri'} onChange={() => setWeeklyScheduleType('mon_fri')} />
                      <b> Weekly 5 Days (Mon – Fri)</b>
                    </label>
                    <label style={{ cursor: 'pointer', fontSize: '13px' }}>
                      <input type="radio" name="selfWeeklySchedule" checked={weeklyScheduleType === 'all_days'} onChange={() => setWeeklyScheduleType('all_days')} />
                      <b> All Days (30 Days Window)</b>
                    </label>
                  </div>

                  <div style={{ margin: '15px 0', padding: '15px', backgroundColor: '#f1f5f9', borderRadius: '8px' }}>
                    <label style={{ marginRight: '20px', cursor: 'pointer' }}>
                      <input type="radio" name="selfTripType" checked={tripType === 'full'} onChange={() => { setTripType('full'); setTripDirection('to_college'); }} />
                      <b> Two-Side (Full Pass)</b>
                    </label>
                    <label style={{ cursor: 'pointer' }}>
                      <input type="radio" name="selfTripType" checked={tripType === 'oneside'} onChange={() => { setTripType('oneside'); setTripDirection('from_college'); }} />
                      <b> One-Side Pass Only</b>
                    </label>
                  </div>
                </>
              )}

              {(passCategory === 'daily' || tripType === 'oneside') && (
                <div style={{ margin: '20px 0', padding: '15px', backgroundColor: '#fef3c7', borderRadius: '8px' }}>
                  <label style={{ marginRight: '20px', cursor: 'pointer' }}>
                    <input type="radio" name="selfDirection" checked={tripDirection === 'from_college'} onChange={() => setTripDirection('from_college')} />
                    <b> College ➔ {boardingPoint} (Evening / Return)</b>
                  </label><br />
                  <label style={{ marginTop: '8px', display: 'inline-block', cursor: 'pointer' }}>
                    <input type="radio" name="selfDirection" checked={tripDirection === 'to_college'} onChange={() => setTripDirection('to_college')} />
                    <b> {boardingPoint} ➔ College (Morning)</b>
                  </label>
                </div>
              )}

              <div style={{ margin: '25px 0', padding: '20px', backgroundColor: '#dcfce7', borderRadius: '8px', textAlign: 'center' }}>
                <h3 style={{ margin: 0, color: '#166534', fontSize: '22px' }}>Total Fee: ₹{calculateSelfFee()}</h3>
                <p style={{ margin: '5px 0 0 0', color: '#15803d', fontWeight: '600' }}>Route: {getSelfRouteLabel()}</p>
              </div>

              <button onClick={initiateSelfPayment} style={{ padding: '14px', width: '100%', backgroundColor: '#16a34a', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '16px' }}>
                Proceed to Pay ₹{calculateSelfFee()}
              </button>
            </div>
          )}

          {/* PROXY BOOKING */}
          {bookingMode === 'proxy' && (
            <div style={{ backgroundColor: 'white', padding: '30px', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '30px' }}>
              <h3 style={{ color: '#0f172a', marginTop: 0 }}>Proxy Pass Booking (For Friend / Peer)</h3>

              <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Beneficiary Role:</label><br />
              <select value={beneficiaryRole} onChange={(e) => setBeneficiaryRole(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '15px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                <option value="student">Student</option>
                <option value="staff">Staff / Lecturer</option>
              </select>

              <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Beneficiary Name:</label><br />
              <input type="text" placeholder="Enter passenger name" value={beneficiaryName} onChange={(e) => setBeneficiaryName(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '15px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} /><br />

              <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Beneficiary Register ID:</label><br />
              <input type="text" placeholder="e.g. CE202602" value={beneficiaryId} onChange={(e) => setBeneficiaryId(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '15px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} /><br />

              <label style={{ fontSize: '13px', fontWeight: '600', color: '#475569' }}>Boarding Point:</label><br />
              <select value={beneficiaryBoarding} onChange={(e) => setBeneficiaryBoarding(e.target.value)} style={{ padding: '10px', width: '100%', marginTop: '5px', marginBottom: '20px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                {boardingPointsData.map((pt, idx) => <option key={idx} value={pt.name}>{pt.name}</option>)}
              </select>

              <div style={{ margin: '20px 0', padding: '15px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <label style={{ marginTop: '4px', display: 'inline-block', cursor: 'pointer', fontWeight: '500' }}>
                  <input type="radio" name="proxyPassCategory" checked={proxyPassCategory === 'daily'} onChange={() => setProxyPassCategory('daily')} />
                  <b> Daily Pass</b>
                </label><br />
                <label style={{ marginTop: '10px', display: 'inline-block', cursor: 'pointer', fontWeight: '500' }}>
                  <input type="radio" name="proxyPassCategory" checked={proxyPassCategory === 'monthly'} onChange={() => setProxyPassCategory('monthly')} />
                  <b> Monthly Pass</b>
                </label>
              </div>

              {proxyPassCategory === 'monthly' && (
                <div style={{ margin: '15px 0', padding: '15px', backgroundColor: '#eff6ff', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: '#1e40af', marginBottom: '8px' }}>Weekly Schedule Pattern:</div>
                  <label style={{ marginRight: '20px', cursor: 'pointer', fontSize: '13px' }}>
                    <input type="radio" name="proxyWeeklySchedule" checked={proxyWeeklySchedule === 'mon_fri'} onChange={() => setProxyWeeklySchedule('mon_fri')} />
                    <b> Weekly 5 Days (Mon – Fri)</b>
                  </label>
                  <label style={{ cursor: 'pointer', fontSize: '13px' }}>
                    <input type="radio" name="proxyWeeklySchedule" checked={proxyWeeklySchedule === 'all_days'} onChange={() => setProxyWeeklySchedule('all_days')} />
                    <b> All Days (30 Days Window)</b>
                  </label>
                </div>
              )}

              <div style={{ margin: '25px 0', padding: '20px', backgroundColor: '#dcfce7', borderRadius: '8px', textAlign: 'center' }}>
                <h3 style={{ margin: 0, color: '#166534', fontSize: '22px' }}>Total Fee: ₹{calculateProxyFee()}</h3>
                <p style={{ margin: '5px 0 0 0', color: '#15803d', fontWeight: '600' }}>Route: {getProxyRouteLabel()}</p>
              </div>

              <button onClick={initiateProxyPayment} style={{ padding: '14px', width: '100%', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '16px' }}>
                Proceed to Pay ₹{calculateProxyFee()} for {beneficiaryName || 'Peer'}
              </button>
            </div>
          )}

          {/* MY PASSES SECTION FOR USER */}
          <div style={{ backgroundColor: 'white', padding: '30px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
              <h3 style={{ color: '#0f172a', margin: 0 }}>🎟️ My Issued Digital Passes</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder="Search ID, name, route..."
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  style={{ padding: '7px 11px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                />
                {['ALL', 'DAILY', 'MONTHLY'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setUserFilterCategory(cat)}
                    style={{
                      padding: '7px 11px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: userFilterCategory === cat ? '#2563eb' : 'white',
                      color: userFilterCategory === cat ? 'white' : '#334155',
                      fontSize: '11px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {userPassesList.length === 0 ? (
              <p style={{ color: '#94a3b8', fontStyle: 'italic', textAlign: 'center', padding: '10px' }}>
                No passes found for this filter.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '15px' }}>
                {userPassesList.map((pass) => {
                  const daysLeft = getDaysRemaining(pass);
                  const isExpiringSoon = pass.category === 'monthly' && !pass.isCancelled && daysLeft !== null && daysLeft <= 5;
                  const isRescheduled = pass.status === 'RESCHEDULED';
                  const dailySecsLeft = getDailyRemainingSeconds(pass);
                  const historyList = Array.isArray(pass.rescheduleHistory) ? pass.rescheduleHistory : [];

                  return (
                    <div
                      key={pass.docId || pass.id}
                      style={{
                        padding: '18px',
                        borderRadius: '10px',
                        border: `1px solid ${pass.isCancelled ? '#fca5a5' : isRescheduled ? '#93c5fd' : isExpiringSoon ? '#f59e0b' : '#cbd5e1'}`,
                        backgroundColor: pass.isCancelled ? '#fef2f2' : isRescheduled ? '#eff6ff' : isExpiringSoon ? '#fffbeb' : '#f8fafc',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '15px'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: '240px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 'bold', color: '#2563eb', fontSize: '16px' }}>{pass.id}</span>
                          <span style={{
                            backgroundColor: pass.isCancelled ? '#fee2e2' : isRescheduled ? '#dbeafe' : '#dcfce7',
                            color: pass.isCancelled ? '#991b1b' : isRescheduled ? '#1e40af' : '#166534',
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontWeight: 'bold',
                            fontSize: '11px'
                          }}>
                            {pass.status || (pass.isCancelled ? 'REFUNDED' : 'ACTIVE')}
                          </span>
                          <span style={{
                            backgroundColor: '#e2e8f0',
                            color: '#0f172a',
                            padding: '2px 7px',
                            borderRadius: '4px',
                            fontWeight: '700',
                            fontSize: '10px'
                          }}>
                            {(pass.holderRole || 'student').toUpperCase()}
                          </span>
                          {isExpiringSoon && (
                            <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '2px 8px', borderRadius: '4px', fontWeight: 'bold', fontSize: '11px' }}>
                              ⚠️ EXPIRES IN {Math.max(0, daysLeft)}D
                            </span>
                          )}
                        </div>

                        <p style={{ margin: '8px 0 0 0', fontSize: '13px', color: '#334155', lineHeight: '1.55' }}>
                          <b>Type & Passenger:</b> {(pass.category || '').toUpperCase()} • {pass.holder} ({pass.holderId})<br />
                          <b>Route:</b> {pass.routeText}<br />
                          <b>Payment Ref:</b> {pass.upiRefId || 'N/A'}<br />
                          <b>Validity / Schedule:</b> {pass.expiry}<br />
                          <b>Rescheduled Dates:</b> +{pass.rescheduledDays || 0} {pass.rescheduledToDate ? `(Latest: ${pass.rescheduledToDate})` : ''}
                        </p>

                        {historyList.length > 0 && (
                          <div style={{ marginTop: '8px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '8px 10px', fontSize: '11px', color: '#334155' }}>
                            <b>Reschedule History:</b>
                            {historyList.map((h, i) => (
                              <div key={i}>• Missed {h.missedDate} ➔ Shifted to {h.shiftedToDate}</div>
                            ))}
                          </div>
                        )}

                        {pass.refundStatus && (
                          <div style={{ marginTop: '8px', backgroundColor: '#fee2e2', color: '#991b1b', padding: '6px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: '700' }}>
                            💸 {pass.refundStatus}
                          </div>
                        )}

                        {pass.category === 'daily' && !pass.isCancelled && !isRescheduled && (
                          <div style={{ marginTop: '8px', display: 'inline-block', backgroundColor: '#fef3c7', color: '#92400e', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 'bold' }}>
                            ⏱️ Timer: {dailySecsLeft > 0 ? formatTime(dailySecsLeft) : '00:00 (Window Elapsed)'}
                          </div>
                        )}
                      </div>

                      {!pass.isCancelled && (
                        <div style={{ textAlign: 'center', backgroundColor: 'white', padding: '8px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <img
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=95x95&data=${encodeURIComponent(pass.id)}`}
                            alt="Pass QR"
                            style={{ display: 'block', width: '95px', height: '95px' }}
                          />
                          <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 'bold' }}>SCAN AT BUS</span>
                        </div>
                      )}

                      <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                        <span style={{ fontSize: '18px', fontWeight: 'bold', color: '#0f172a' }}>
                          ₹{pass.amount}
                        </span>

                        {!pass.isCancelled && (
                          <>
                            <button
                              onClick={() => openRescheduleModal(pass)}
                              style={{ padding: '6px 12px', backgroundColor: '#2563eb', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
                            >
                              🔄 Reschedule Date
                            </button>
                            <button
                              onClick={() => handleRefundOrCancelPass(pass)}
                              style={{ padding: '6px 12px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
                            >
                              💸 Refund
                            </button>
                            {pass.category === 'monthly' && (
                              <button
                                onClick={() => downloadPassCalendarInvite(pass)}
                                style={{ padding: '6px 12px', backgroundColor: '#0284c7', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
                              >
                                📅 Calendar Alert
                              </button>
                            )}
                            <button
                              onClick={() => handlePrintPass(pass)}
                              style={{ padding: '6px 12px', backgroundColor: '#0f172a', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}
                            >
                              🖨️ Print Pass
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>
      )}

    </div>
  );
}

export default App;