/**
 * Asynchronous storage adapter that simulates network delays if desired,
 * ensures deep cloning to avoid shared memory mutations, and matches REST API ergonomics.
 */

/** Yeh ek async function hai jo localStorage se data laata hai aur agar data milta hai toh usko return karta hai, 
nahi toh fallback ka value deta hai.
Isme “<T>” lagane ka matlab hai generic TypeScript function bana rahe hain – yaani kisi bhi type ka data aayega 
(T number, string, ya object, kuch bhi ho sakta hai).
Function ka naam “getItemAsync” hai – yeh Promise return karta hai, toh isko await karke use karte hain async code mein.*/

// Parameters samjho:
// key: string   => localStorage mein kaunsa key se data uthana hai
// fallback: T   => agar kuch nahi mila storage mein toh yeh value default return hogi

// Jab function call hota hai:
// 1. Try-catch use kara error handle ke liye (jaise invalid JSON ya storage fail ho jaye).
// 2. Agar data milta hai toh JSON.parse kar ke usko hum T type mein cast kar dete (type assertion “as T”).
// 3. structuredClone(parsed) use kara – taaki deep copy mile, original memory mutate na ho (bade objects mein yeh important hai).
// 4. Agar kuch bhi fail hua ya data mila hi nahi toh fallback value deep clone karke dega as Promise resolve.

// Jab run karega: await getItemAsync<User>('some-key', defaultUser);

// Nichhe neeche function likh diya hai hinglish comments ke sath:

export function getItemAsync<T>(key: string, fallback: T): Promise<T> {
  // Is function ke andar ek naya Promise banaya gaya hai
  return new Promise((resolve) => {
    try {
      // localStorage se item get karo
      const data = localStorage.getItem(key);
      if (data) {
        // Agar data mil gaya toh JSON parse karo aur usko type T mein cast karo
        const parsed = JSON.parse(data) as T;
        // Deep copy karne ke liye structuredClone use kiya, taaki baad mein mutate karne par asli data change na ho
        resolve(structuredClone(parsed));
        return;
      }
    } catch (e) {
      // Agar kuch bhi error aaya (JSON parse, storage fail), error log kar do
      console.error(`Error reading ${key} from storage:`, e);
    }
    // Agar data nahi mila ya error aayi toh fallback value ka deep copy return karo
    resolve(structuredClone(fallback));
  });
}

export function setItemAsync<T>(key: string, value: T): Promise<T> {
  return new Promise((resolve) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.error(`Error writing ${key} to storage:`, e);
    }
    resolve(structuredClone(value));
  });
}

export function removeItemAsync(key: string): Promise<void> {
  return new Promise((resolve) => {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      console.error(`Error removing ${key} from storage:`, e);
    }
    resolve();
  });
}
