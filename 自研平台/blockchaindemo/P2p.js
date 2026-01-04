const net = require('net'); 
const messageType = require('./messages-type.js');
const Messages = require('./messages.js'); 
const {
    REQUEST_LATEST_BLOCK,
    RECEIVE_LATEST_BLOCK,
    REQUEST_BLOCKCHAIN,
    RECEIVE_BLOCKCHAIN,
    HANDSHAKE
} = messageType;

class PeerToPeer {
   
    constructor(blcokchain) {
        this.peers = []; 
        this.blockchain = blcokchain; 
        this.serverPort = null; 
    }

    startServer(port) {
        this.serverPort = port; 
        const server = net.createServer((socket) => {
            this.initConnection(socket); 
        }).listen(port);
        console.log(`Server started on port ${port}`);
    }
  
    discoverPeers() {
       
        console.log("发现对等节点功能需要手动实现，请使用 'connect' 命令连接其他节点");
    }
    
    connectToPeer(host, port) {
        const socket = net.connect(port, host, () => {
            console.log(`Connected to peer ${host}:${port}`);
           
            socket.targetHost = host;
            socket.targetPort = port;
            this.initConnection(socket);
        })

        socket.on('error', (err) => {
            console.log(`Error connecting to peer ${host}:${port}`, err.message);
        })
    }
   
    closeConnection() {
        this.peers.forEach(peer => {
            try {
                peer.end(); 
            } catch (err) {
                console.log(`Error closing peer connection: ${err.message}`);
            }
        });
        this.peers = []; 
        console.log('All connections closed.');
    }
  
    broadcastLatest() {
        this.broadcast(Messages.sendLatestBlock(this.blockchain.latestBlock));
    }
 
    broadcast(message) {
        this.peers.forEach(peer => {
            this.write(peer, message);
        });
    }
   
    write(peer, message) {
        peer.write(JSON.stringify(message));
    }

    initConnection(connection) {
        
        const existingPeer = this.peers.find(peer => {
            return peer.remoteAddress === connection.remoteAddress && peer.remotePort === connection.remotePort
        });
        if (!existingPeer) {
           
            connection.peerInfo = {
                host: connection.targetHost || connection.remoteAddress,
                port: connection.targetPort || connection.remotePort,
                connectedAt: new Date()
            };
            
            this.peers.push(connection); 
            this.initMessageHandler(connection); 
            this.initErrorHandler(connection); 
            
           
            if (this.serverPort) {
                this.write(connection, Messages.sendHandshake(this.serverPort));
            }
            
            this.write(connection, Messages.getLatestBlock());
            console.log(`New peer connected: ${connection.remoteAddress}:${connection.remotePort}`);
        }
    }
  
    initMessageHandler(connection) {
        let buffer = ''; 
        connection.on("data", data => {
            buffer += data.toString("utf8"); 
          
            let boundary = buffer.indexOf('}{');
            while (boundary !== -1) {
               
                const messageStr = buffer.substring(0, boundary + 1);
                buffer = buffer.substring(boundary + 1);
                try {
                    const message = JSON.parse(messageStr);
                    this.handleMessage(connection, message); 
                } catch (err) {
                    console.error('Error parsing message:', err.message);
                }
                boundary = buffer.indexOf('}{');
            }
            
            if (buffer.length > 0) {
                try {
                    const message = JSON.parse(buffer);
                    this.handleMessage(connection, message);
                    buffer = '';
                } catch (err) {    
                }
            }
        });
    }
 
    initErrorHandler(connection) {
        connection.on("error", err => {
            console.error(`Connection error: ${err.message}`);
            
            this.peers = this.peers.filter(peer => peer !== connection);
        });
        
        
        connection.on("close", () => {
            console.log(`Connection closed: ${connection.peerInfo?.host || connection.remoteAddress}:${connection.peerInfo?.port || connection.remotePort}`);
           
            this.peers = this.peers.filter(peer => peer !== connection);
        });
    }
  
    handleMessage(peer, message) {
        switch (message.type) {
            case HANDSHAKE:
                
                if (message.data && message.data.port) {
                    peer.peerInfo.port = message.data.port;
                    console.log(`Received handshake from peer, updated port to ${message.data.port}`);
                }
                break;
            case REQUEST_LATEST_BLOCK:
              
                this.write(peer, Messages.sendLatestBlock(this.blockchain.latestBlock));
                break;
            case REQUEST_BLOCKCHAIN:
             
                this.write(peer, Messages.sendBlockchain(this.blockchain.get()));
                break;
            case RECEIVE_LATEST_BLOCK:
                
                this.handleReceivedLatestBlock(message, peer);
                break;
            case RECEIVE_BLOCKCHAIN:
                
                this.handleReceivedBlockchain(message);
                break;
            default:
                throw "Received invalid message.";
        }
    }
 
    handleReceivedLatestBlock(message, peer) {
        const receivedBlock = message.data; 
        const latestBlock = this.blockchain.latestBlock;

   
        if (latestBlock.hash === receivedBlock.previousHash) {
            try {
                this.blockchain.addBlock(receivedBlock); 
            } catch (err) {
                throw err;
            }
        } else if (receivedBlock.index > latestBlock.index) {
            
            this.write(peer, Messages.getBlockchain());
        } else {
           
        }
    }
   
    handleReceivedBlockchain(message) {
        const receivedChain = message.data;

        try {
            this.blockchain.replaceChain(receivedChain); 
        } catch (err) {
            throw err;
        }
    }
}

module.exports = PeerToPeer;