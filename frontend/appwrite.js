import { Client, Account } from 'appwrite';

const client = new Client()
    .setEndpoint('https://fra.cloud.appwrite.io/v1') // Aapka endpoint
    .setProject('69f1855b00380e5b97ca');               // Appwrite 
export const account = new Account(client);

